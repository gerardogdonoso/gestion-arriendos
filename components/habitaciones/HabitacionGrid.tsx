// Grilla de 20 habitaciones — Server Component
// BRD: PR-007, CE-001 | SPEC §3.1

import HabitacionCard from "./HabitacionCard";
import type { EstadoPago } from "@/types";

type HabitacionVista = {
  numero: number;
  estado: "libre" | "activo";
  arrendatario?: {
    id: number;
    nombre: string;
    estadoPago: EstadoPago;
    diasRestantes: number;
  };
};

async function getHabitaciones(): Promise<HabitacionVista[]> {
  const baseUrl = process.env.VERCEL_URL
    ? `https://${process.env.VERCEL_URL}`
    : "http://localhost:3000";
  const res = await fetch(`${baseUrl}/api/habitaciones`, {
    cache: "no-store", // siempre datos frescos
  });

  if (!res.ok) throw new Error("Error al cargar habitaciones");
  const json = await res.json();
  return json.data as HabitacionVista[];
}

export default async function HabitacionGrid() {
  const habitaciones = await getHabitaciones();

  return (
    <div>
      {/* Leyenda */}
      <div className="flex flex-wrap gap-4 mb-4 text-sm text-gray-600">
        <span className="flex items-center gap-1.5">
          <span className="w-3 h-3 rounded-full bg-green-500 inline-block" /> Pagado
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-3 h-3 rounded-full bg-yellow-500 inline-block" /> Parcial
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-3 h-3 rounded-full bg-red-500 inline-block" /> Impago
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-3 h-3 rounded-full bg-gray-400 inline-block" /> Libre
        </span>
      </div>

      {/* Grilla 4 columnas en móvil, 5 en tablet+ */}
      <div className="grid grid-cols-4 sm:grid-cols-5 gap-2.5">
        {habitaciones.map((h) => (
          <HabitacionCard key={h.numero} habitacion={h} />
        ))}
      </div>
    </div>
  );
}
