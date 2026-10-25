// scripts/reparar-b006-octubre.mjs
// One-off: quita los 2 pagos de octubre-2026 que se confirmaron con una plata que ya se
// había gastado en septiembre (residuo del bug B-006; ver B-007 en docs/BUG-LEDGER.md).
//
// Qué pasó: al registrar a estas dos personas, el abono de entrada (150.000) quedó
// «disponible» aunque ya había pagado septiembre, y con ese abono se confirmó octubre sin
// plata nueva. En 1-7 lo hizo el propio cierre por baja (app/api/arrendatarios/[id]/route.ts,
// D-03; el pago nace 34 ms después de marcar la baja). En 1-12 el pago nace 8 s ANTES de la
// baja, así que no fue el cierre por baja sino una confirmación de mes
// (app/api/pagos-mensuales/route.ts; descarte: el alta fue el 2-oct y la migración es de mayo).
// Ninguna de las dos pagó octubre (pagaron solo el 5-sep y no renovaron; lo confirmó el dueño
// el 2026-10-24), así que esos pagos inflan «Total a recaudar este mes» y «Recaudado» de
// octubre en 300.000.
//
// PagoMensual a quitar (medidos en solo lectura el 2026-10-24):
//   id 186 → arrendatario 35 (hab 1-7),  10/2026, 150000, confirmado 2026-10-05T00:29:48.690Z
//   id 190 → arrendatario 36 (hab 1-12), 10/2026, 150000, confirmado 2026-10-05T23:33:25.097Z
//
// Efecto en el panel de recaudación de octubre (al 2026-10-24):
//   Total a recaudar este mes  2.810.000 → 2.510.000
//   Recaudado en octubre       2.510.000 → 2.210.000
//   Falta por recaudar         300.000 (no cambia)
//   Recaudado en el año        baja 300.000
//
// OJO: la app no permite borrar un PagoMensual (RN-013). Este script es la excepción, por
// eso es de un solo uso y borra SOLO si cada fila coincide exacto con lo verificado: si algo
// cambió (otro monto, la persona ya no está de baja, entró otro abono), no borra nada.
//
// Uso (desde la raíz del proyecto; la BD sale de .env y ahí apunta a PRODUCCIÓN):
//   node scripts/reparar-b006-octubre.mjs             modo de prueba: muestra y NO borra
//   node scripts/reparar-b006-octubre.mjs --aplicar   borra de verdad (transacción atómica)
//
// Antes de borrar guarda en la carpeta temporal un .sql con los INSERT para deshacerlo, y
// los imprime también en pantalla.

import { writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const OBJETIVOS = [
  { pagoId: 186, arrendatarioId: 35, mes: 10, anio: 2026, monto: 150000 },
  { pagoId: 190, arrendatarioId: 36, mes: 10, anio: 2026, monto: 150000 },
];

// Los dos pagos nacieron pegados a la baja (+34 ms y −8,4 s). Un pago más lejano que esto no es el caso.
const MARGEN_BAJA_MS = 2 * 60 * 1000;

function sqlInsert(p) {
  const f = (d) => `'${new Date(d).toISOString()}'`;
  return (
    `INSERT INTO "PagoMensual" ("id","arrendatarioId","mes","anio","monto","confirmadoEn","createdAt","updatedAt") ` +
    `VALUES (${p.id}, ${p.arrendatarioId}, ${p.mes}, ${p.anio}, ${p.monto}, ${f(p.confirmadoEn)}, ${f(p.createdAt)}, ${f(p.updatedAt)});`
  );
}

async function revisar(prisma, o) {
  const pago = await prisma.pagoMensual.findUnique({
    where: { id: o.pagoId },
    include: {
      arrendatario: {
        select: {
          piso: true,
          habitacion: true,
          estado: true,
          fechaBaja: true,
          abonos: { select: { monto: true } },
          pagosMensuales: { select: { monto: true } },
        },
      },
    },
  });
  if (!pago) return { o, pago: null, problemas: [] };

  const a = pago.arrendatario;
  const problemas = [];
  if (pago.arrendatarioId !== o.arrendatarioId) problemas.push(`es de otro arrendatario (${pago.arrendatarioId})`);
  if (pago.mes !== o.mes || pago.anio !== o.anio) problemas.push(`es de ${pago.mes}/${pago.anio}, no de ${o.mes}/${o.anio}`);
  if (pago.monto !== o.monto) problemas.push(`vale ${pago.monto}, no ${o.monto}`);
  if (a.estado !== "baja" || !a.fechaBaja) {
    problemas.push("la persona ya no figura de baja");
  } else if (Math.abs(pago.confirmadoEn - a.fechaBaja) > MARGEN_BAJA_MS) {
    problemas.push("no se creó junto con la baja (más de 2 minutos de diferencia)");
  }
  const abonado = a.abonos.reduce((s, b) => s + b.monto, 0);
  const confirmado = a.pagosMensuales.reduce((s, p) => s + p.monto, 0);
  if (abonado !== o.monto || confirmado !== 2 * o.monto) {
    problemas.push(`abonado ${abonado} y confirmado ${confirmado}: ya no calza con un solo abono de ${o.monto} y dos meses confirmados`);
  }
  return { o, pago, a, abonado, confirmado, problemas };
}

export async function main(prisma, { aplicar = false, carpetaRespaldo = tmpdir() } = {}) {
  console.log(aplicar ? "MODO APLICAR: se borrará de verdad." : "MODO DE PRUEBA: no se borra nada.");

  const revisados = [];
  for (const o of OBJETIVOS) revisados.push(await revisar(prisma, o));

  for (const r of revisados.filter((x) => x.pago === null)) {
    console.log(`El pago ${r.o.pagoId} ya no existe: nada que hacer con él.`);
  }
  const presentes = revisados.filter((x) => x.pago !== null);
  if (presentes.length === 0) {
    console.log("Nada que reparar.");
    return { borrados: 0, problemas: [] };
  }

  const problemas = presentes.flatMap((r) => r.problemas.map((p) => `pago ${r.o.pagoId}: ${p}`));
  if (problemas.length > 0) {
    console.log("NO SE BORRA NADA. Los datos ya no coinciden con lo verificado el 2026-10-24:");
    for (const p of problemas) console.log("  -", p);
    return { borrados: 0, problemas };
  }

  console.log("Se quitarán estos pagos de octubre (de personas de baja que no pagaron octubre):");
  console.table(
    presentes.map(({ o, pago, a, abonado, confirmado }) => ({
      pagoId: o.pagoId,
      habitacion: `${a.piso}-${a.habitacion}`,
      mes: `${pago.mes}/${pago.anio}`,
      monto: pago.monto,
      confirmadoEn: pago.confirmadoEn.toISOString(),
      segundosDespuesDeLaBaja: ((pago.confirmadoEn - a.fechaBaja) / 1000).toFixed(1),
      abonado,
      confirmado,
    }))
  );

  const sumaOctubre = async () =>
    (await prisma.pagoMensual.aggregate({ where: { mes: 10, anio: 2026 }, _sum: { monto: true } }))._sum.monto ?? 0;
  const aQuitar = presentes.reduce((s, r) => s + r.pago.monto, 0);
  const antes = await sumaOctubre();
  console.log(`Suma de los pagos confirmados de octubre-2026: ${antes} → quedaría en ${antes - aQuitar}.`);
  console.log(`«Total a recaudar este mes» y «Recaudado» bajan ${aQuitar} cada uno; «Falta por recaudar» no cambia.`);

  const sql = presentes.map((r) => sqlInsert(r.pago)).join("\n");
  console.log(`\nRespaldo (INSERT para deshacer):\n${sql}\n`);

  if (!aplicar) {
    console.log("No se borró nada. Para borrar de verdad: node scripts/reparar-b006-octubre.mjs --aplicar");
    return { borrados: 0, problemas: [] };
  }

  const archivo = join(carpetaRespaldo, `respaldo-b006-pagos-octubre-${Date.now()}.sql`);
  writeFileSync(archivo, `${sql}\n`, "utf8");
  console.log("Respaldo guardado en:", archivo);

  await prisma.$transaction(async (tx) => {
    for (const r of presentes) {
      const { count } = await tx.pagoMensual.deleteMany({
        where: { id: r.o.pagoId, arrendatarioId: r.o.arrendatarioId, mes: r.o.mes, anio: r.o.anio, monto: r.o.monto },
      });
      if (count !== 1) {
        throw new Error(`pago ${r.o.pagoId}: se esperaba borrar 1 fila y fueron ${count}; se deshace todo`);
      }
    }
  });

  const despues = await sumaOctubre();
  if (despues !== antes - aQuitar) {
    console.log(`ATENCIÓN: la suma de octubre quedó en ${despues} y se esperaba ${antes - aQuitar}. Revisa el panel.`);
  } else {
    console.log(`Listo: se borraron ${presentes.length} pagos. Suma de octubre-2026: ${antes} → ${despues}.`);
  }
  return { borrados: presentes.length, problemas: [] };
}

// Se ejecuta solo, salvo que otro archivo lo importe a propósito (las pruebas del script).
if (process.env.REPARAR_B006_SOLO_IMPORTAR !== "1") {
  const { PrismaClient } = await import("@prisma/client");
  const prisma = new PrismaClient();
  try {
    const r = await main(prisma, { aplicar: process.argv.includes("--aplicar") });
    if (r.problemas.length > 0) process.exitCode = 1;
  } catch (e) {
    console.error(e);
    process.exitCode = 1;
  } finally {
    await prisma.$disconnect();
  }
}
