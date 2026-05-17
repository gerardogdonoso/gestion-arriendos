// Página: registrar abono para un arrendatario
// BRD: PR-002, RN-011, RN-012 | SPEC §2.5

import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import { prisma } from "@/lib/db";
import PagoForm from "@/components/pagos/PagoForm";

export default async function PagoPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const arrendatario = await prisma.arrendatario.findUnique({
    where: { id: Number(id) },
    include: {
      pagos: true,
    },
  });

  if (!arrendatario) notFound();
  if (arrendatario.estado === "baja") redirect(`/arrendatarios/${id}`);

  const hoy = new Date();
  const mesActual = hoy.getMonth() + 1;
  const anioActual = hoy.getFullYear();

  const abonadoMes = arrendatario.pagos
    .filter((p) => p.mes === mesActual && p.anio === anioActual)
    .reduce((sum, p) => sum + p.monto, 0);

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
            montoEsperado={arrendatario.monto}
            totalAbonado={abonadoMes}
            mesActual={mesActual}
            anioActual={anioActual}
          />
        </div>
      </div>
    </div>
  );
}
