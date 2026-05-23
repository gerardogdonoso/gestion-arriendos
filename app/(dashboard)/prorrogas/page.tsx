// Lista consolidada de prórrogas activas + accesos rápidos
// BRD: PR-003 | SPEC §2.6

export const dynamic = "force-dynamic";

import Link from "next/link";
import { prisma } from "@/lib/db";

const MESES = [
  "", "Ene", "Feb", "Mar", "Abr", "May", "Jun",
  "Jul", "Ago", "Sep", "Oct", "Nov", "Dic",
];

// Fecha (Y/M/D) interpretada en TZ Chile, para evitar drift por UTC en Vercel.
function ymdChile(d: Date): { anio: number; mes: number; dia: number } {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Santiago",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(d);
  const get = (t: string) => Number(parts.find((p) => p.type === t)!.value);
  return { anio: get("year"), mes: get("month"), dia: get("day") };
}

function diasEntre(desde: { anio: number; mes: number; dia: number }, hasta: { anio: number; mes: number; dia: number }): number {
  const a = Date.UTC(desde.anio, desde.mes - 1, desde.dia);
  const b = Date.UTC(hasta.anio, hasta.mes - 1, hasta.dia);
  return Math.round((b - a) / (1000 * 60 * 60 * 24));
}

export default async function ProrrogasPage() {
  const hoy = new Date();
  const h = ymdChile(hoy);
  const mesActual = h.mes;
  const anioActual = h.anio;

  // Solo arrendatarios activos con prórroga vigente este mes
  const arrendatarios = await prisma.arrendatario.findMany({
    where: {
      estado: "activo",
      prorrogas: {
        some: {
          OR: [
            { tipo: "permanente" },
            { tipo: "temporal", mes: mesActual, anio: anioActual },
          ],
        },
      },
    },
    orderBy: { habitacion: "asc" },
    include: {
      prorrogas: {
        where: {
          OR: [
            { tipo: "permanente" },
            { tipo: "temporal", mes: mesActual, anio: anioActual },
          ],
        },
        orderBy: { createdAt: "desc" },
      },
    },
  });

  // Para cada prórroga calcular fecha límite y días restantes (en TZ Chile)
  const items = arrendatarios.map((arr) => {
    const p = arr.prorrogas[0];
    const fechaProrroga = ymdChile(new Date(p.nuevaFechaPago));
    // Permanente: la fecha relevante es el día-N del mes actual.
    // Temporal: la fecha está ligada a su (mes, anio).
    const deadline =
      p.tipo === "permanente"
        ? { anio: anioActual, mes: mesActual, dia: fechaProrroga.dia }
        : fechaProrroga;
    const dias = diasEntre(h, deadline);
    return { arr, prorroga: p, deadline, dias, vencida: dias < 0 };
  });

  // Total deudas penalización pendientes
  const todasProrrogas = await prisma.prorroga.findMany({
    where: { tipo: "permanente", penalizacionPagada: false },
  });
  const deudaTotal = todasProrrogas.reduce(
    (s, p) => s + (p.deudaPenalizacion ?? 0),
    0
  );

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="max-w-2xl mx-auto px-4 py-6 space-y-4">
        <div className="flex items-center gap-3">
          <Link href="/" className="text-gray-500 hover:text-gray-700 text-sm">← Volver</Link>
          <h1 className="text-xl font-bold text-gray-900">Prórrogas</h1>
        </div>

        {/* Resumen deudas penalización */}
        {deudaTotal > 0 && (
          <div className="bg-orange-50 border border-orange-200 rounded-xl p-3 text-sm">
            <p className="text-orange-700">
              <span className="font-bold">${deudaTotal.toLocaleString("es-CL")}</span>{" "}
              pendiente en penalizaciones ({todasProrrogas.length} prórroga{todasProrrogas.length !== 1 ? "s" : ""} permanente{todasProrrogas.length !== 1 ? "s" : ""})
            </p>
          </div>
        )}

        {/* Prórrogas vigentes */}
        {items.length === 0 ? (
          <div className="bg-white rounded-xl border border-gray-200 p-6 text-center text-sm text-gray-400">
            No hay prórrogas vigentes este mes
          </div>
        ) : (
          <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
            <div className="px-4 py-3 border-b border-gray-200 bg-gray-50">
              <h2 className="font-semibold text-gray-800 text-sm">
                Prórrogas vigentes ({items.length})
              </h2>
            </div>
            <ul className="divide-y divide-gray-100">
              {items.map(({ arr, prorroga: p, deadline, dias, vencida }) => {
                const esTemporal = p.tipo === "temporal";
                const fechaStr = `${String(deadline.dia).padStart(2, "0")}-${String(deadline.mes).padStart(2, "0")}-${deadline.anio}`;
                const diasLabel =
                  dias === 0
                    ? "vence hoy"
                    : dias > 0
                    ? `${dias}d restantes`
                    : `${Math.abs(dias)}d vencido`;
                return (
                  <li key={arr.id}>
                    <Link
                      href={`/arrendatarios/${arr.id}`}
                      className="block px-4 py-3 hover:bg-gray-50"
                    >
                      <div className="flex items-center gap-3">
                        <span
                          className={`flex-shrink-0 w-3 h-3 rounded-full ${
                            vencida ? "bg-red-500" : "bg-green-500"
                          }`}
                          aria-label={vencida ? "Vencida" : "Vigente"}
                        />
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between mb-0.5">
                            <span className="font-medium text-gray-900 truncate">
                              {arr.nombre}
                            </span>
                            <span className="text-xs text-gray-400 flex-shrink-0 ml-2">
                              Hab. {arr.habitacion}
                            </span>
                          </div>
                          <div className="flex items-center gap-2 text-xs flex-wrap">
                            <span
                              className={`px-2 py-0.5 rounded-full font-medium ${
                                esTemporal
                                  ? "bg-blue-100 text-blue-700"
                                  : "bg-purple-100 text-purple-700"
                              }`}
                            >
                              {esTemporal ? "Temporal" : "Permanente"}
                            </span>
                            <span className="text-gray-700 font-mono">
                              {fechaStr}
                            </span>
                            <span
                              className={`font-medium ${
                                vencida ? "text-red-600" : "text-green-700"
                              }`}
                            >
                              {diasLabel}
                            </span>
                            {esTemporal && p.mes && (
                              <span className="text-gray-400">
                                ({MESES[p.mes]} {p.anio})
                              </span>
                            )}
                            {p.deudaPenalizacion && p.deudaPenalizacion > 0 && (
                              <span className="text-orange-600 ml-auto">
                                +${p.deudaPenalizacion.toLocaleString("es-CL")}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
}
