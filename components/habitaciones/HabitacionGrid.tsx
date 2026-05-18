// Grilla de 20 habitaciones — Server Component
// BRD: PR-007, CE-001 | SPEC §3.1

import HabitacionCard from "./HabitacionCard";
import { prisma } from "@/lib/db";
import { calcularEstadoPago, calcularDiasRestantes } from "@/lib/negocio/semaforo";
import { obtenerFechaPagoVigente } from "@/lib/negocio/prorroga";
import type { EstadoPago } from "@/types";

const TOTAL_HABITACIONES = 20;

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
  const hoy = new Date();
  const mesActual = hoy.getMonth() + 1;
  const anioActual = hoy.getFullYear();

  const arrendatarios = await prisma.arrendatario.findMany({
    where: { estado: "activo" },
    include: {
      pagos: {
        where: { mes: mesActual, anio: anioActual },
      },
      prorrogas: {
        where: {
          OR: [
            { tipo: "permanente" },
            { tipo: "temporal", mes: mesActual, anio: anioActual },
          ],
        },
        orderBy: { createdAt: "desc" },
        take: 1,
      },
    },
  });

  const porHabitacion = new Map(arrendatarios.map((a) => [a.habitacion, a]));

  return Array.from({ length: TOTAL_HABITACIONES }, (_, i) => {
    const numero = i + 1;
    const arrendatario = porHabitacion.get(numero);

    if (!arrendatario) return { numero, estado: "libre" as const };

    const prorrogaActiva = arrendatario.prorrogas[0] ?? null;
    const fechaPagoVig = obtenerFechaPagoVigente(
      arrendatario.fechaPagoVig,
      prorrogaActiva
        ? {
            tipo: prorrogaActiva.tipo as "temporal" | "permanente",
            nuevaFechaPago: prorrogaActiva.nuevaFechaPago,
            mes: prorrogaActiva.mes ?? undefined,
            anio: prorrogaActiva.anio ?? undefined,
          }
        : null,
      mesActual,
      anioActual
    );

    const totalAbonado = arrendatario.pagos.reduce((sum, p) => sum + p.monto, 0);

    return {
      numero,
      estado: "activo" as const,
      arrendatario: {
        id: arrendatario.id,
        nombre: arrendatario.nombre,
        estadoPago: calcularEstadoPago(
          arrendatario.monto,
          totalAbonado,
          fechaPagoVig,
          hoy,
          mesActual,
          anioActual
        ),
        diasRestantes: calcularDiasRestantes(fechaPagoVig, hoy),
      },
    };
  });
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
