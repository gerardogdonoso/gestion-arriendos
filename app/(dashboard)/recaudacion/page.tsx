// Dashboard de recaudación
// BRD: PR-006, DA-014, DA-015, DA-016, CE-004 | SPEC §2.7

import Link from "next/link";
import { headers } from "next/headers";
import RecaudacionDashboard from "@/components/recaudacion/RecaudacionDashboard";

async function getRecaudacion(anio: number) {
  const h = await headers();
  const host = h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? "http";
  const baseUrl = `${proto}://${host}`;
  const res = await fetch(`${baseUrl}/api/recaudacion?anio=${anio}`, {
    cache: "no-store",
  });
  if (!res.ok) throw new Error("Error al cargar recaudación");
  return (await res.json()).data;
}

export default async function RecaudacionPage() {
  const anioActual = new Date().getFullYear();
  const data = await getRecaudacion(anioActual);

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="max-w-2xl mx-auto px-4 py-6">
        <div className="flex items-center gap-3 mb-6">
          <Link
            href="/"
            className="text-gray-500 hover:text-gray-700 text-sm"
          >
            ← Volver
          </Link>
          <h1 className="text-2xl font-bold text-gray-900">Recaudación</h1>
        </div>

        <RecaudacionDashboard data={data} />
      </div>
    </div>
  );
}
