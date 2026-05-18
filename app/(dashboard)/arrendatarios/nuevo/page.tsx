// Página: registrar nuevo arrendatario
// BRD: PR-001, RN-001, CB-007 | SPEC §2.2

import { prisma } from "@/lib/db";
import ArrendatarioForm from "@/components/arrendatarios/ArrendatarioForm";
import Link from "next/link";

const PISOS = [
  { piso: 1, total: 18 },
  { piso: 2, total: 5 },
];

async function getHabitacionesLibres(): Promise<{ piso: number; habitacion: number }[]> {
  const ocupadas = await prisma.arrendatario.findMany({
    where: { estado: "activo" },
    select: { piso: true, habitacion: true },
  });
  const ocupadasSet = new Set(ocupadas.map((a) => `${a.piso}-${a.habitacion}`));
  return PISOS.flatMap(({ piso, total }) =>
    Array.from({ length: total }, (_, i) => ({ piso, habitacion: i + 1 })).filter(
      ({ piso: p, habitacion: h }) => !ocupadasSet.has(`${p}-${h}`)
    )
  );
}

export default async function NuevoArrendatarioPage({
  searchParams,
}: {
  searchParams: Promise<{ habitacion?: string; piso?: string }>;
}) {
  const params = await searchParams;
  const habitacionesLibres = await getHabitacionesLibres();
  const habitacionPreseleccionada = params.habitacion
    ? Number(params.habitacion)
    : undefined;
  const pisoPreseleccionado = params.piso
    ? Number(params.piso)
    : undefined;

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="max-w-lg mx-auto px-4 py-6">
        {/* Header */}
        <div className="flex items-center gap-3 mb-6">
          <Link
            href="/"
            className="text-gray-500 hover:text-gray-700 text-sm"
          >
            ← Volver
          </Link>
          <h1 className="text-xl font-bold text-gray-900">
            Nuevo arrendatario
          </h1>
        </div>

        {habitacionesLibres.length === 0 ? (
          <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4 text-sm text-yellow-800">
            No hay habitaciones disponibles. Da de baja a un arrendatario
            primero.
          </div>
        ) : (
          <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-5">
            <ArrendatarioForm
              habitacionesLibres={habitacionesLibres}
              habitacionPreseleccionada={habitacionPreseleccionada}
              pisoPreseleccionado={pisoPreseleccionado}
            />
          </div>
        )}
      </div>
    </div>
  );
}
