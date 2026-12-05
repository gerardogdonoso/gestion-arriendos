// API: POST /api/pagos-mensuales — confirmar pago del mes
// Paga todos los meses que los abonos del ciclo alcancen a cubrir (FIFO: más antiguo primero).

import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { creditoDisponible } from "@/lib/negocio/abonos";
import { mesesImpagosLista, tieneDeudaVencida, ymdEnChile } from "@/lib/negocio/semaforo";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { arrendatarioId, mes, anio } = body;

    if (!arrendatarioId || !mes || !anio) {
      return NextResponse.json({ error: "Todos los campos son requeridos" }, { status: 400 });
    }

    const mesNum = Number(mes);
    const anioNum = Number(anio);

    if (mesNum < 1 || mesNum > 12) {
      return NextResponse.json({ error: "Mes inválido" }, { status: 400 });
    }

    const arrendatario = await prisma.arrendatario.findUnique({
      where: { id: Number(arrendatarioId) },
      include: {
        abonos: { select: { monto: true, createdAt: true } },
        pagosMensuales: { select: { confirmadoEn: true, mes: true, anio: true, monto: true } },
      },
    });
    if (!arrendatario) {
      return NextResponse.json({ error: "Arrendatario no encontrado" }, { status: 404 });
    }

    // Crédito disponible: abonos aún no usados, incluido lo que sobró de pagos anteriores (D-11).
    const totalAbonos = creditoDisponible(arrendatario.abonos, arrendatario.pagosMensuales);

    // Helper: filtrar lista de meses a solo aquellos cuya fecha de vencimiento
    // (anio, mes, fechaPagoVig) ya pasó en TZ Chile. Evita pagar meses adelantados.
    const hoy = new Date();
    const { anio: hA, mes: hM, dia: hD } = ymdEnChile(hoy);
    const hoyInt = hA * 10000 + hM * 100 + hD;
    const soloVencidos = (lista: Array<{ mes: number; anio: number }>) =>
      lista.filter(({ mes: m, anio: a }) => {
        const vencInt = a * 10000 + m * 100 + arrendatario.fechaPagoVig;
        return vencInt <= hoyInt;
      });

    // Sin abonos: FIFO — confirmar el mes más antiguo impago primero.
    if (totalAbonos === 0) {
      const meses = soloVencidos(mesesImpagosLista(
        arrendatario.pagosMensuales,
        arrendatario.fechaEntrada,
        mesNum,
        anioNum
      ));
      if (meses.length === 0) {
        return NextResponse.json(
          { error: "No hay meses pendientes de pago" },
          { status: 409 }
        );
      }
      const { mes: m, anio: a } = meses[0]; // más antiguo primero
      const ahora = new Date();
      const pago = await prisma.pagoMensual.upsert({
        where: {
          arrendatarioId_mes_anio: {
            arrendatarioId: Number(arrendatarioId),
            mes: m,
            anio: a,
          },
        },
        update: { confirmadoEn: ahora, monto: arrendatario.monto },
        create: {
          arrendatarioId: Number(arrendatarioId),
          mes: m,
          anio: a,
          monto: arrendatario.monto,
          confirmadoEn: ahora,
        },
      });

      await autoSaldarProrrogas(arrendatario, [{ mes: m, anio: a }], mesNum, anioNum);

      return NextResponse.json(
        { data: { ids: [pago.id], mesesPagados: [{ mes: m, anio: a }] } },
        { status: 201 }
      );
    }

    // Con abonos insuficientes: bloquear.
    if (totalAbonos < arrendatario.monto) {
      return NextResponse.json(
        { error: "Abonos insuficientes para cubrir un mes completo" },
        { status: 422 }
      );
    }

    // Con abonos suficientes: FIFO — pagar todos los meses vencidos que alcance.
    const meses = soloVencidos(mesesImpagosLista(
      arrendatario.pagosMensuales,
      arrendatario.fechaEntrada,
      mesNum,
      anioNum
    ));

    let saldo = totalAbonos;
    const mesesAPagar = meses.filter(() => {
      if (saldo >= arrendatario.monto) {
        saldo -= arrendatario.monto;
        return true;
      }
      return false;
    });

    if (mesesAPagar.length === 0) {
      return NextResponse.json(
        { error: "No hay meses pendientes de pago" },
        { status: 409 }
      );
    }

    const ahora = new Date();
    const pagos = await prisma.$transaction(
      mesesAPagar.map(({ mes: m, anio: a }) =>
        prisma.pagoMensual.upsert({
          where: {
            arrendatarioId_mes_anio: {
              arrendatarioId: Number(arrendatarioId),
              mes: m,
              anio: a,
            },
          },
          update: { confirmadoEn: ahora, monto: arrendatario.monto },
          create: {
            arrendatarioId: Number(arrendatarioId),
            mes: m,
            anio: a,
            monto: arrendatario.monto,
            confirmadoEn: ahora,
          },
        })
      )
    );

    await autoSaldarProrrogas(arrendatario, mesesAPagar, mesNum, anioNum);

    return NextResponse.json({ data: { ids: pagos.map((p) => p.id), mesesPagados: mesesAPagar } }, { status: 201 });
  } catch (error) {
    console.error("[POST /api/pagos-mensuales]", error);
    return NextResponse.json({ error: "Error al confirmar pago" }, { status: 500 });
  }
}

async function autoSaldarProrrogas(
  arrendatario: { id: number; fechaEntrada: Date; pagosMensuales: Array<{ mes: number; anio: number }> },
  mesesRecienPagados: Array<{ mes: number; anio: number }>,
  mesActual: number,
  anioActual: number
) {
  const pagosActualizados = [
    ...arrendatario.pagosMensuales,
    ...mesesRecienPagados,
  ];
  const sigueConDeuda = tieneDeudaVencida(
    pagosActualizados,
    arrendatario.fechaEntrada,
    mesActual,
    anioActual
  );
  if (!sigueConDeuda) {
    await prisma.prorroga.updateMany({
      where: {
        arrendatarioId: arrendatario.id,
        tipo: "permanente",
        penalizacionPagada: false,
      },
      data: { penalizacionPagada: true },
    });
  }
}
