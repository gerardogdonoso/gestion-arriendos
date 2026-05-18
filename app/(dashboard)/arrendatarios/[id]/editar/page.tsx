// Edición de datos personales de un arrendatario existente

import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import EditarDatosPersonalesForm from "@/components/arrendatarios/EditarDatosPersonalesForm";

export default async function EditarArrendatarioPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  const arrendatario = await prisma.arrendatario.findUnique({
    where: { id: Number(id) },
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
            Editar datos personales
          </h1>
        </div>

        <div className="bg-white rounded-xl border border-gray-200 p-4">
          <EditarDatosPersonalesForm
            arrendatario={{
              id: arrendatario.id,
              nombre: arrendatario.nombre,
              tipoIdentificacion: arrendatario.tipoIdentificacion,
              identificacion: arrendatario.identificacion,
              direccion: arrendatario.direccion,
              telefono: arrendatario.telefono,
              nombreEmergencia: arrendatario.nombreEmergencia,
              telefonoEmergencia: arrendatario.telefonoEmergencia,
            }}
          />
        </div>
      </div>
    </div>
  );
}
