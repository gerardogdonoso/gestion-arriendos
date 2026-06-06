// Página: registrar prórroga para un arrendatario
// BRD: PR-003 | SPEC §2.6 (versión por arrendatario)

import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import { prisma } from "@/lib/db";
import ProrrogaForm from "@/components/prorrogas/ProrrogaForm";
import { obtenerFechaAncla } from "@/lib/negocio/penalizacion";
import { ultimoMesConDeuda } from "@/lib/negocio/semaforo";

function toISODate(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export default async function ProrrogaPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const arrendatario = await prisma.arrendatario.findUnique({
    where: { id: Number(id) },
    include: {
      prorrogas: { orderBy: { createdAt: "desc" } },
      pagosMensuales: { select: { mes: true, anio: true } },
    },
  });

  if (!arrendatario) notFound();
  if (arrendatario.estado === "baja") redirect(`/arrendatarios/${id}`);

  const ancla = obtenerFechaAncla(
    new Date(arrendatario.fechaEntrada),
    arrendatario.fechaPagoOrig,
    arrendatario.prorrogas
  );

  const hoy = new Date();
  const mesActual = hoy.getMonth() + 1;
  const anioActual = hoy.getFullYear();
  const ultimoImpago = ultimoMesConDeuda(
    arrendatario.pagosMensuales,
    arrendatario.fechaEntrada,
    mesActual,
    anioActual
  );
  const ultimoVencimientoImpago = ultimoImpago
    ? new Date(ultimoImpago.anio, ultimoImpago.mes - 1, ancla.getDate(), 12, 0, 0, 0)
    : null;
  const ultimoVencimientoImpagaISO = ultimoVencimientoImpago
    ? toISODate(ultimoVencimientoImpago)
    : undefined;

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="max-w-lg mx-auto px-4 py-6">
        <div className="flex items-center gap-3 mb-6">
          <Link href={`/arrendatarios/${id}`} className="text-gray-500 hover:text-gray-700 text-sm">
            ← Volver
          </Link>
          <div>
            <h1 className="text-xl font-bold text-gray-900">Registrar prórroga</h1>
            <p className="text-sm text-gray-500">
              {arrendatario.nombre} · Hab. {arrendatario.habitacion}
            </p>
          </div>
        </div>

        <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-5">
          <ProrrogaForm
            arrendatarioId={arrendatario.id}
            arrendatario={{
              nombre: arrendatario.nombre,
              fechaEntrada: arrendatario.fechaEntrada.toISOString(),
              fechaPagoOrig: arrendatario.fechaPagoOrig,
              monto: arrendatario.monto,
            }}
            fechaAnclaISO={toISODate(ancla)}
            ultimoVencimientoImpagaISO={ultimoVencimientoImpagaISO}
          />
        </div>
      </div>
    </div>
  );
}
