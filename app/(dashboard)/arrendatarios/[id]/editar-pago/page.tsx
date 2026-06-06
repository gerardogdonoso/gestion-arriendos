// Edición de datos de pago de un arrendatario existente

import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import EditarDatosPagoForm from "@/components/arrendatarios/EditarDatosPagoForm";

export default async function EditarDatosPagoPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  const arrendatario = await prisma.arrendatario.findUnique({
    where: { id: Number(id) },
    include: {
      pagosMensuales: { select: { mes: true, anio: true } },
    },
  });

  if (!arrendatario) notFound();

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="max-w-lg mx-auto px-4 py-6 space-y-4">
        <div className="flex items-center gap-3">
          <Link
            href={`/arrendatarios/${arrendatario.id}`}
            className="text-gray-500 hover:text-gray-700 text-sm"
          >
            ← Volver
          </Link>
          <h1 className="text-xl font-bold text-gray-900 flex-1">
            Editar datos de pago
          </h1>
        </div>

        <div className="bg-blue-50 border border-blue-200 rounded-lg p-3 text-xs text-blue-800">
          <strong>{arrendatario.nombre}</strong> · Piso {arrendatario.piso} · Hab. {arrendatario.habitacion}
        </div>

        <div className="bg-white rounded-xl border border-gray-200 p-4">
          <EditarDatosPagoForm
            arrendatario={{
              id: arrendatario.id,
              monto: arrendatario.monto,
              fechaEntrada: arrendatario.fechaEntrada.toISOString(),
              fechaPagoOrig: arrendatario.fechaPagoOrig,
            }}
            fechaPagoVig={arrendatario.fechaPagoVig}
            pagosMensuales={arrendatario.pagosMensuales}
          />
        </div>
      </div>
    </div>
  );
}
