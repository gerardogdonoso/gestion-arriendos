// Vista general — grilla de habitaciones con semáforo
// BRD: PR-007, CE-001 | SPEC §2.1

export const dynamic = "force-dynamic";

import { Suspense } from "react";
import Link from "next/link";
import HabitacionGrid from "@/components/habitaciones/HabitacionGrid";
import LogoutButton from "@/components/auth/LogoutButton";

function GridSkeleton() {
  return (
    <div className="grid grid-cols-4 sm:grid-cols-5 gap-2.5">
      {Array.from({ length: 20 }).map((_, i) => (
        <div
          key={i}
          className="h-24 rounded-xl bg-gray-200 animate-pulse"
        />
      ))}
    </div>
  );
}

export default function DashboardPage() {
  const ahora = new Date();
  const mesAnio = ahora.toLocaleDateString("es-CL", {
    month: "long",
    year: "numeric",
  });

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="max-w-2xl mx-auto px-4 py-6">
        {/* Header */}
        <div className="flex items-center justify-between mb-6">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">
              Gestión de Arriendos
            </h1>
            <p className="text-sm text-gray-500 capitalize">{mesAnio}</p>
          </div>
          <Link
            href="/arrendatarios/nuevo"
            className="bg-blue-600 text-white text-sm font-medium px-4 py-2 rounded-lg hover:bg-blue-700 transition-colors"
          >
            + Nuevo
          </Link>
        </div>

        {/* Grilla con skeleton mientras carga */}
        <Suspense fallback={<GridSkeleton />}>
          <HabitacionGrid />
        </Suspense>

        {/* Navegación inferior */}
        <nav className="mt-8 flex justify-around border-t pt-4 text-sm text-gray-600">
          <Link href="/recaudacion" className="flex flex-col items-center gap-1 hover:text-blue-600">
            <span className="text-xl">💰</span>
            <span>Recaudación</span>
          </Link>
<Link href="/boletas" className="flex flex-col items-center gap-1 hover:text-blue-600">
            <span className="text-xl">📋</span>
            <span>Boletas</span>
          </Link>
          <Link href="/prorrogas" className="flex flex-col items-center gap-1 hover:text-blue-600">
            <span className="text-xl">📅</span>
            <span>Prórrogas</span>
          </Link>
          <Link href="/avisos" className="flex flex-col items-center gap-1 hover:text-blue-600">
            <span className="text-xl">🔔</span>
            <span>Avisos</span>
          </Link>
          <LogoutButton />
        </nav>
      </div>
    </div>
  );
}
