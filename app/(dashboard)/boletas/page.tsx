export const dynamic = "force-dynamic";

import Link from "next/link";
import { prisma } from "@/lib/db";

export default async function BoletasPage() {
  const arrendatarios = await prisma.arrendatario.findMany({
    where: { tipoIdentificacion: "rut", estado: "activo" },
    select: {
      id: true,
      nombre: true,
      identificacion: true,
      direccion: true,
      piso: true,
      habitacion: true,
      monto: true,
    },
    orderBy: { nombre: "asc" },
  });

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="max-w-2xl mx-auto px-4 py-6 space-y-4">
        <div className="flex items-center gap-3">
          <Link href="/" className="text-gray-500 hover:text-gray-700 text-sm">
            ← Volver
          </Link>
          <h1 className="text-xl font-bold text-gray-900 flex-1">
            Boletas — Arrendatarios con RUT
          </h1>
        </div>

        {arrendatarios.length === 0 ? (
          <p className="text-sm text-gray-500 text-center py-8">
            No hay arrendatarios activos con RUT chileno.
          </p>
        ) : (
          <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-gray-50 border-b border-gray-200 text-left text-xs font-semibold text-gray-600 uppercase tracking-wide">
                    <th className="px-3 py-2.5">Domicilio Destinatario</th>
                    <th className="px-3 py-2.5">RUT</th>
                    <th className="px-3 py-2.5">Nombres</th>
                    <th className="px-3 py-2.5">Domicilio</th>
                    <th className="px-3 py-2.5 text-right">Monto</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {arrendatarios.map((a) => (
                    <tr key={a.id} className="hover:bg-gray-50">
                      <td className="px-3 py-2.5 whitespace-nowrap">
                        Piso {a.piso} · Hab. {a.habitacion}
                      </td>
                      <td className="px-3 py-2.5 whitespace-nowrap font-mono text-xs">
                        {a.identificacion ?? "—"}
                      </td>
                      <td className="px-3 py-2.5">
                        <Link
                          href={`/arrendatarios/${a.id}`}
                          className="text-blue-600 hover:underline"
                        >
                          {a.nombre}
                        </Link>
                      </td>
                      <td className="px-3 py-2.5 text-gray-600">
                        {a.direccion ?? "—"}
                      </td>
                      <td className="px-3 py-2.5 text-right font-medium whitespace-nowrap">
                        ${a.monto.toLocaleString("es-CL")}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="bg-gray-50 border-t border-gray-200 font-semibold">
                    <td colSpan={4} className="px-3 py-2.5 text-right text-xs text-gray-600 uppercase">
                      Total ({arrendatarios.length} arrendatario{arrendatarios.length !== 1 ? "s" : ""})
                    </td>
                    <td className="px-3 py-2.5 text-right whitespace-nowrap">
                      ${arrendatarios.reduce((s, a) => s + a.monto, 0).toLocaleString("es-CL")}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
