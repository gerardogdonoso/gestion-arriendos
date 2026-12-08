// Prórrogas: las vigentes (con «Anular») y el historial de todas las demás, con el motivo.
// BRD: PR-003, RN-023, CB-017, CB-018 | SPEC §2.6 | D-12

export const dynamic = "force-dynamic";

import Link from "next/link";
import { prisma } from "@/lib/db";
import { ymdEnChile } from "@/lib/negocio/semaforo";
import { estadoProrroga, type EstadoProrroga } from "@/lib/negocio/estado-prorroga";
import AnularProrrogaButton from "@/components/prorrogas/AnularProrrogaButton";

type Ymd = { anio: number; mes: number; dia: number };

const fechaStr = (f: Ymd) =>
  `${String(f.dia).padStart(2, "0")}-${String(f.mes).padStart(2, "0")}-${f.anio}`;
const fechaDe = (d: Date) => fechaStr(ymdEnChile(d));

function diasEntre(desde: Ymd, hasta: Ymd): number {
  const a = Date.UTC(desde.anio, desde.mes - 1, desde.dia);
  const b = Date.UTC(hasta.anio, hasta.mes - 1, hasta.dia);
  return Math.round((b - a) / (1000 * 60 * 60 * 24));
}

/** Por qué una prórroga pasó al historial, en palabras del dueño, y el color del texto. */
function motivo(e: EstadoProrroga): { texto: string; color: string } {
  switch (e.estado) {
    case "pagada":
      return {
        texto: e.registradoEl ? `Mes pagado · registrado el ${fechaDe(e.registradoEl)}` : "Mes pagado",
        color: "text-green-700",
      };
    case "no_pago":
      return {
        texto: e.por
          ? `No pagó en la fecha · nueva prórroga al ${fechaDe(e.por.nuevaFechaPago)}`
          : "No pagó en la fecha",
        color: "text-red-700",
      };
    case "reemplazada":
      return {
        texto:
          e.por.tipo === "permanente"
            ? "Reemplazada por una prórroga permanente"
            : `Cambió la fecha al ${fechaDe(e.por.nuevaFechaPago)}`,
        color: "text-gray-700",
      };
    case "anulada":
      return { texto: `Anulada el ${fechaDe(e.el)}`, color: "text-gray-600" };
    case "multa_pagada":
      return { texto: "Multa pagada", color: "text-gray-700" };
    case "baja":
      return { texto: "Dado de baja antes de resolverla", color: "text-gray-600" };
    case "vigente":
      return { texto: "Vigente", color: "text-violet-700" };
  }
}

export default async function ProrrogasPage() {
  const hoy = new Date();
  const h = ymdEnChile(hoy);

  // Todas las personas con alguna prórroga, con TODAS sus prórrogas (para saber si una posterior
  // reemplazó a otra) y sus meses pagados (para saber si se pagó el mes de la fecha).
  const arrendatarios = await prisma.arrendatario.findMany({
    where: { prorrogas: { some: {} } },
    include: {
      prorrogas: { orderBy: { createdAt: "desc" } },
      pagosMensuales: { select: { mes: true, anio: true, confirmadoEn: true } },
    },
  });

  const filas = arrendatarios.flatMap((arr) =>
    arr.prorrogas.map((p) => ({
      arr,
      p,
      fecha: ymdEnChile(p.nuevaFechaPago),
      estado: estadoProrroga(p, arr.prorrogas, arr.pagosMensuales, hoy, arr.estado === "activo"),
    }))
  );
  const ordenFecha = (a: (typeof filas)[number], b: (typeof filas)[number]) =>
    a.p.nuevaFechaPago.getTime() - b.p.nuevaFechaPago.getTime() || a.p.id - b.p.id;

  const vigentes = filas.filter((f) => f.estado.estado === "vigente").sort(ordenFecha);
  const historial = filas.filter((f) => f.estado.estado !== "vigente").sort((a, b) => ordenFecha(b, a));

  // Total de multas pendientes (prórrogas permanentes con la multa sin pagar)
  const multasPendientes = await prisma.prorroga.findMany({
    where: { tipo: "permanente", penalizacionPagada: false },
  });
  const deudaTotal = multasPendientes.reduce((s, p) => s + (p.deudaPenalizacion ?? 0), 0);

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="max-w-2xl mx-auto px-4 py-6 space-y-4">
        <div className="flex items-center gap-3">
          <Link href="/" className="text-gray-500 hover:text-gray-700 text-sm">← Volver</Link>
          <h1 className="text-xl font-bold text-gray-900">Prórrogas</h1>
        </div>

        {deudaTotal > 0 && (
          <p className="text-sm text-orange-700">
            <span className="font-bold">${deudaTotal.toLocaleString("es-CL")}</span>{" "}
            pendiente en multas ({multasPendientes.length} prórroga{multasPendientes.length !== 1 ? "s" : ""} permanente{multasPendientes.length !== 1 ? "s" : ""})
          </p>
        )}

        {/* Vigentes */}
        <section>
          <h2 className="font-semibold text-gray-800 text-sm mb-2">Vigentes ({vigentes.length})</h2>
          {vigentes.length === 0 ? (
            <p className="text-sm text-gray-500">No hay prórrogas vigentes.</p>
          ) : (
            <ul className="bg-white rounded-xl border border-gray-200 divide-y divide-gray-100 overflow-hidden">
              {vigentes.map(({ arr, p, fecha }) => {
                const esTemporal = p.tipo === "temporal";
                const dias = diasEntre(h, fecha);
                const detalle = esTemporal
                  ? `Paga el ${fechaStr(fecha)} · ${dias === 0 ? "es hoy" : `faltan ${dias} día${dias === 1 ? "" : "s"}`}`
                  : `Permanente: paga el día ${fecha.dia} de cada mes`;
                return (
                  <li key={p.id} className="flex items-center gap-2 pr-2">
                    <Link
                      href={`/arrendatarios/${arr.id}`}
                      className="flex-1 min-w-0 flex items-center gap-3 px-4 py-3 hover:bg-gray-50"
                    >
                      <span
                        className="flex-shrink-0 inline-flex items-center justify-center min-w-[1.75rem] h-7 px-1 rounded-md bg-violet-600 text-white text-sm font-bold"
                        aria-hidden="true"
                      >
                        {fecha.dia}
                      </span>
                      <span className="flex-1 min-w-0">
                        <span className="flex items-baseline justify-between gap-2">
                          <span className="font-medium text-gray-900 truncate">{arr.nombre}</span>
                          <span className="text-xs text-gray-500 flex-shrink-0">
                            Hab. {arr.piso}-{arr.habitacion}
                          </span>
                        </span>
                        <span className="block text-xs text-gray-600">
                          {detalle}
                          {!esTemporal && (p.deudaPenalizacion ?? 0) > 0 && (
                            <span className="text-orange-700">
                              {" "}· multa ${(p.deudaPenalizacion ?? 0).toLocaleString("es-CL")}
                            </span>
                          )}
                        </span>
                      </span>
                    </Link>
                    {esTemporal && (
                      <AnularProrrogaButton prorrogaId={p.id} nombre={arr.nombre} fecha={fechaStr(fecha)} />
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {/* Historial: plegado (revelación progresiva) */}
        {historial.length > 0 && (
          <details className="group">
            <summary className="cursor-pointer select-none text-sm font-semibold text-gray-800 py-2">
              Historial ({historial.length})
            </summary>
            <ul className="bg-white rounded-xl border border-gray-200 divide-y divide-gray-100 overflow-hidden">
              {historial.map(({ arr, p, fecha, estado }) => {
                const m = motivo(estado);
                return (
                  <li key={p.id}>
                    <Link href={`/arrendatarios/${arr.id}`} className="block px-4 py-3 hover:bg-gray-50">
                      <span className="flex items-baseline justify-between gap-2">
                        <span className="font-medium text-gray-900 truncate">{arr.nombre}</span>
                        <span className="text-xs text-gray-500 flex-shrink-0">
                          Hab. {arr.piso}-{arr.habitacion}
                        </span>
                      </span>
                      <span className="block text-xs text-gray-600">
                        {p.tipo === "temporal"
                          ? `Prometió pagar el ${fechaStr(fecha)}`
                          : `Permanente: día de pago cambiado al ${fecha.dia}`}
                      </span>
                      <span className={`block text-xs font-medium ${m.color}`}>{m.texto}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </details>
        )}
      </div>
    </div>
  );
}
