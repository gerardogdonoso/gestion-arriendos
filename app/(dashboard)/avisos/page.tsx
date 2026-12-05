// Avisos push: activar en este dispositivo + últimos avisos enviados
// BRD: AL-009, AL-010, PR-010, CE-006 | SPEC §2.8

export const dynamic = "force-dynamic";

import Link from "next/link";
import { prisma } from "@/lib/db";
import { ymdEnChile } from "@/lib/negocio/semaforo";
import ActivarAvisos from "@/components/avisos/ActivarAvisos";

const MESES = [
  "", "enero", "febrero", "marzo", "abril", "mayo", "junio",
  "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre",
];

type AvisoEnviado = {
  clave: string;
  arrendatarioId: number;
  nombre: string;
  habitacion: number;
  detalle: string;
  enviadoEn: Date;
};

const LIMITE = 5;

// Cada historial se lee por separado: si falla uno (por ejemplo la tabla nueva), el otro igual se muestra.
async function cargarUltimosAvisos(): Promise<{ avisos: AvisoEnviado[]; fallo: boolean; parcial: boolean }> {
  try {
    const arrendatario = { select: { id: true, nombre: true, habitacion: true } };
    const [rVencimientos, rCompromisos] = await Promise.allSettled([
      prisma.avisoVencimiento.findMany({
        orderBy: { enviadoEn: "desc" },
        take: LIMITE,
        include: { arrendatario },
      }),
      prisma.avisoCompromiso.findMany({
        orderBy: { enviadoEn: "desc" },
        take: LIMITE,
        include: { prorroga: { select: { nuevaFechaPago: true, arrendatario } } },
      }),
    ]);
    for (const r of [rVencimientos, rCompromisos]) {
      if (r.status === "rejected") console.error("[/avisos] no se pudo leer parte del historial", r.reason);
    }
    if (rVencimientos.status === "rejected" && rCompromisos.status === "rejected") {
      return { avisos: [], fallo: true, parcial: false };
    }
    const vencimientos = rVencimientos.status === "fulfilled" ? rVencimientos.value : [];
    const compromisos = rCompromisos.status === "fulfilled" ? rCompromisos.value : [];
    const parcial = rVencimientos.status === "rejected" || rCompromisos.status === "rejected";

    const avisos: AvisoEnviado[] = [
      ...vencimientos.map((a) => ({
        clave: `v-${a.id}`,
        arrendatarioId: a.arrendatario.id,
        nombre: a.arrendatario.nombre,
        habitacion: a.arrendatario.habitacion,
        detalle: `Plazo de ${MESES[a.mes]}`,
        enviadoEn: a.enviadoEn,
      })),
      ...compromisos.map((a) => {
        const f = ymdEnChile(a.prorroga.nuevaFechaPago);
        return {
          clave: `c-${a.id}`,
          arrendatarioId: a.prorroga.arrendatario.id,
          nombre: a.prorroga.arrendatario.nombre,
          habitacion: a.prorroga.arrendatario.habitacion,
          detalle: `Compromiso de pago del ${f.dia} de ${MESES[f.mes]}`,
          enviadoEn: a.enviadoEn,
        };
      }),
    ]
      .sort((a, b) => b.enviadoEn.getTime() - a.enviadoEn.getTime())
      .slice(0, LIMITE);

    return { avisos, fallo: false, parcial };
  } catch (error) {
    console.error("[/avisos] no se pudo leer el historial", error);
    return { avisos: [], fallo: true, parcial: false };
  }
}

export default async function AvisosPage() {
  const { avisos, fallo, parcial } = await cargarUltimosAvisos();

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="max-w-2xl mx-auto px-4 py-6 space-y-4">
        <div className="flex items-center gap-3">
          <Link href="/" className="text-gray-500 hover:text-gray-700 text-sm">← Volver</Link>
          <h1 className="text-xl font-bold text-gray-900">Avisos</h1>
        </div>

        <div className="text-sm text-gray-600 space-y-2">
          <p>
            Te avisamos con una notificación en tu teléfono cuando vence el plazo de pago de un arrendatario, es decir,
            cuando su habitación pasa a rojo. Una sola vez por plazo, sin repetir.
          </p>
          <p>
            También te avisamos el día en que una persona se comprometió a pagar (una prórroga temporal), si el mes
            sigue sin pago confirmado. Una sola vez por prórroga.
          </p>
        </div>

        <ActivarAvisos />

        <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
          <div className="px-4 py-3 border-b border-gray-200 bg-gray-50">
            <h2 className="font-semibold text-gray-800 text-sm">Últimos avisos enviados</h2>
          </div>
          {parcial && (
            <p className="px-4 py-2 text-xs text-amber-700 bg-amber-50 border-b border-amber-100">
              No se pudo cargar una parte del historial; lo que ves puede estar incompleto.
            </p>
          )}
          {fallo ? (
            <p className="p-4 text-sm text-red-700">No se pudo cargar el historial de avisos.</p>
          ) : avisos.length === 0 ? (
            <p className="p-4 text-sm text-gray-400">Todavía no se ha enviado ningún aviso.</p>
          ) : (
            <ul className="divide-y divide-gray-100">
              {avisos.map((a) => (
                <li key={a.clave}>
                  <Link href={`/arrendatarios/${a.arrendatarioId}`} className="block px-4 py-3 hover:bg-gray-50">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium text-gray-900 truncate">{a.nombre}</span>
                      <span className="text-xs text-gray-400 flex-shrink-0">Hab. {a.habitacion}</span>
                    </div>
                    <p className="text-xs text-gray-500">
                      {a.detalle} · enviado el{" "}
                      {a.enviadoEn.toLocaleString("es-CL", {
                        timeZone: "America/Santiago",
                        day: "2-digit",
                        month: "short",
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </p>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
