// Página: registrar abono para un arrendatario

export const dynamic = "force-dynamic";

import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import { prisma } from "@/lib/db";
import PagoForm from "@/components/pagos/PagoForm";
import HistorialPagosLista from "@/components/pagos/HistorialPagosLista";

export default async function PagoPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const arrendatario = await prisma.arrendatario.findUnique({
    where: { id: Number(id) },
    include: {
      abonos: { orderBy: { fechaAbono: "desc" } },
      pagosMensuales: { select: { monto: true } },
    },
  });

  if (!arrendatario) notFound();
  if (arrendatario.estado === "baja") redirect(`/arrendatarios/${id}`);

  const totalAbonos = arrendatario.abonos.reduce((s, a) => s + a.monto, 0);
  const totalConfirmado = arrendatario.pagosMensuales.reduce((s, p) => s + p.monto, 0);
  const abonosDisponibles = Math.max(0, totalAbonos - totalConfirmado);

  const abonosEntries = arrendatario.abonos.map((a) => ({
    id: a.id,
    monto: a.monto,
    fechaAbono: a.fechaAbono.toISOString(),
  }));

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="max-w-lg mx-auto px-4 py-6">
        <div className="flex items-center gap-3 mb-6">
          <Link href={`/arrendatarios/${id}`} className="text-gray-500 hover:text-gray-700 text-sm">
            ← Volver
          </Link>
          <div>
            <h1 className="text-xl font-bold text-gray-900">Registrar abono</h1>
            <p className="text-sm text-gray-500">{arrendatario.nombre} · Hab. {arrendatario.habitacion}</p>
          </div>
        </div>

        <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-5">
          <PagoForm
            arrendatarioId={arrendatario.id}
            monto={arrendatario.monto}
            abonosDisponibles={abonosDisponibles}
          />
        </div>

        {abonosEntries.length > 0 && (
          <div className="bg-white rounded-xl border border-gray-200 p-5 mt-4">
            <h2 className="font-semibold text-gray-800 mb-3">Abonos registrados</h2>
            <HistorialPagosLista abonos={abonosEntries} />
          </div>
        )}
      </div>
    </div>
  );
}
