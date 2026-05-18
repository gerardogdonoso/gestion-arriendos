// Lista consolidada de prórrogas activas + accesos rápidos
// BRD: PR-003 | SPEC §2.6

import Link from "next/link";
import { prisma } from "@/lib/db";

const MESES = [
  "", "Ene", "Feb", "Mar", "Abr", "May", "Jun",
  "Jul", "Ago", "Sep", "Oct", "Nov", "Dic",
];

export default async function ProrrogasPage() {
  const hoy = new Date();
  const mesActual = hoy.getMonth() + 1;
  const anioActual = hoy.getFullYear();

  // 1. Arrendatarios activos con prórroga activa este mes
  const arrendatarios = await prisma.arrendatario.findMany({
    where: { estado: "activo" },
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

  const conProrroga = arrendatarios.filter((a) => a.prorrogas.length > 0);
  const sinProrroga = arrendatarios.filter((a) => a.prorrogas.length === 0);

  // 2. Total deudas penalización pendientes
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

        {/* Con prórroga activa */}
        {conProrroga.length > 0 && (
          <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
            <div className="px-4 py-3 border-b border-gray-200 bg-gray-50">
              <h2 className="font-semibold text-gray-800 text-sm">
                Con prórroga activa ({conProrroga.length})
              </h2>
            </div>
            <ul className="divide-y divide-gray-100">
              {conProrroga.map((arr) => {
                const p = arr.prorrogas[0];
                const esTemporal = p.tipo === "temporal";
                return (
                  <li key={arr.id}>
                    <Link
                      href={`/arrendatarios/${arr.id}`}
                      className="block px-4 py-3 hover:bg-gray-50"
                    >
                      <div className="flex items-center justify-between mb-1">
                        <span className="font-medium text-gray-900">
                          {arr.nombre}
                        </span>
                        <span className="text-xs text-gray-400">
                          Hab. {arr.habitacion}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 text-xs">
                        <span className={`px-2 py-0.5 rounded-full font-medium ${
                          esTemporal
                            ? "bg-blue-100 text-blue-700"
                            : "bg-purple-100 text-purple-700"
                        }`}>
                          {esTemporal ? "Temporal" : "Permanente"}
                        </span>
                        <span className="text-gray-500">
                          Día {arr.fechaPagoOrig} →{" "}
                          <strong>
                            {new Date(p.nuevaFechaPago).toLocaleDateString("es-CL")}
                          </strong>
                          {esTemporal && p.mes && ` (${MESES[p.mes]} ${p.anio})`}
                        </span>
                        {p.deudaPenalizacion && p.deudaPenalizacion > 0 && (
                          <span className="text-orange-600 ml-auto">
                            +${p.deudaPenalizacion.toLocaleString("es-CL")}
                          </span>
                        )}
                      </div>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        )}

        {/* Sin prórroga — acceso a registrar */}
        <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
          <div className="px-4 py-3 border-b border-gray-200 bg-gray-50">
            <h2 className="font-semibold text-gray-800 text-sm">
              Sin prórroga este mes ({sinProrroga.length})
            </h2>
          </div>
          {sinProrroga.length === 0 ? (
            <p className="px-4 py-3 text-sm text-gray-400 italic">
              Todos los arrendatarios activos tienen prórroga
            </p>
          ) : (
            <ul className="divide-y divide-gray-100">
              {sinProrroga.map((arr) => (
                <li key={arr.id}>
                  <Link
                    href={`/arrendatarios/${arr.id}/prorroga`}
                    className="flex items-center justify-between px-4 py-3 hover:bg-gray-50"
                  >
                    <div>
                      <span className="font-medium text-gray-900">
                        {arr.nombre}
                      </span>
                      <span className="text-xs text-gray-400 ml-2">
                        Hab. {arr.habitacion} · Día {arr.fechaPagoVig}
                      </span>
                    </div>
                    <span className="text-blue-600 text-sm font-medium">
                      +Prórroga
                    </span>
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
