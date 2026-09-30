// Avisos push: activar en este dispositivo + últimos avisos enviados
// BRD: AL-009, PR-010, CE-006 | SPEC §2.8

export const dynamic = "force-dynamic";

import Link from "next/link";
import { prisma } from "@/lib/db";
import ActivarAvisos from "@/components/avisos/ActivarAvisos";

const MESES = [
  "", "enero", "febrero", "marzo", "abril", "mayo", "junio",
  "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre",
];

async function cargarUltimosAvisos() {
  try {
    return {
      avisos: await prisma.avisoVencimiento.findMany({
        orderBy: { enviadoEn: "desc" },
        take: 5,
        include: { arrendatario: { select: { id: true, nombre: true, habitacion: true } } },
      }),
      fallo: false,
    };
  } catch (error) {
    console.error("[/avisos] no se pudo leer el historial", error);
    return { avisos: [], fallo: true };
  }
}

export default async function AvisosPage() {
  const { avisos, fallo } = await cargarUltimosAvisos();

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="max-w-2xl mx-auto px-4 py-6 space-y-4">
        <div className="flex items-center gap-3">
          <Link href="/" className="text-gray-500 hover:text-gray-700 text-sm">← Volver</Link>
          <h1 className="text-xl font-bold text-gray-900">Avisos</h1>
        </div>

        <p className="text-sm text-gray-600">
          Te avisamos con una notificación en tu teléfono cuando vence el plazo de pago de un arrendatario, es decir,
          cuando su habitación pasa a rojo. Una sola vez por plazo, sin repetir.
        </p>

        <ActivarAvisos />

        <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
          <div className="px-4 py-3 border-b border-gray-200 bg-gray-50">
            <h2 className="font-semibold text-gray-800 text-sm">Últimos avisos enviados</h2>
          </div>
          {fallo ? (
            <p className="p-4 text-sm text-red-700">No se pudo cargar el historial de avisos.</p>
          ) : avisos.length === 0 ? (
            <p className="p-4 text-sm text-gray-400">Todavía no se ha enviado ningún aviso.</p>
          ) : (
            <ul className="divide-y divide-gray-100">
              {avisos.map((a) => (
                <li key={a.id}>
                  <Link href={`/arrendatarios/${a.arrendatario.id}`} className="block px-4 py-3 hover:bg-gray-50">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium text-gray-900 truncate">{a.arrendatario.nombre}</span>
                      <span className="text-xs text-gray-400 flex-shrink-0">Hab. {a.arrendatario.habitacion}</span>
                    </div>
                    <p className="text-xs text-gray-500">
                      Plazo de {MESES[a.mes]} · enviado el{" "}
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
