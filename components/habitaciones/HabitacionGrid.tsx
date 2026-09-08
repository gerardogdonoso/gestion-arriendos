// Grilla de habitaciones por piso — Server Component
// BRD: PR-007, CE-001 | SPEC §3.1

import HabitacionCard from "./HabitacionCard";
import { prisma } from "@/lib/db";
import { calcularEstadoPago, calcularDiasParaProximoPago, tieneDeudaVencida, primerMesConDeuda } from "@/lib/negocio/semaforo";
import { PISOS } from "@/lib/negocio/habitaciones";
import type { EstadoPago } from "@/types";

type HabitacionVista = {
  piso: number;
  numero: number;
  estado: "libre" | "activo";
  arrendatario?: {
    id: number;
    nombre: string;
    estadoPago: EstadoPago;
    diasRestantes: number;
    tieneProrroga: boolean;
  };
};

async function getHabitaciones(): Promise<{ piso: number; habitaciones: HabitacionVista[] }[]> {
  const hoy = new Date();
  const mesActual = hoy.getMonth() + 1;
  const anioActual = hoy.getFullYear();

  const arrendatarios = await prisma.arrendatario.findMany({
    where: { estado: "activo" },
    include: {
      pagosMensuales: {}, // todos los meses para detectar deuda histórica
      prorrogas: {
        where: {
          OR: [
            { tipo: "permanente", penalizacionPagada: false },
            { tipo: "temporal", mes: mesActual, anio: anioActual },
          ],
        },
      },
    },
  });

  const porClave = new Map(arrendatarios.map((a) => [`${a.piso}-${a.habitacion}`, a]));

  return PISOS.map(({ piso, total }) => {
    const habitaciones = Array.from({ length: total }, (_, i) => {
      const numero = i + 1;
      const arrendatario = porClave.get(`${piso}-${numero}`);

      if (!arrendatario) return { piso, numero, estado: "libre" as const };

      // La prórroga temporal NO afecta semáforo ni countdown (solo las alertas).
      // fechaPagoVig ya refleja cualquier prórroga permanente.
      const fechaPagoVig = arrendatario.fechaPagoVig;

      const mesActualPagado = arrendatario.pagosMensuales.some(
        (p) => p.mes === mesActual && p.anio === anioActual
      );
      const deudaVencida = tieneDeudaVencida(
        arrendatario.pagosMensuales,
        arrendatario.fechaEntrada,
        mesActual,
        anioActual
      );

      const primerDeuda = mesActualPagado
        ? null
        : primerMesConDeuda(arrendatario.pagosMensuales, arrendatario.fechaEntrada, mesActual, anioActual);

      return {
        piso,
        numero,
        estado: "activo" as const,
        arrendatario: {
          id: arrendatario.id,
          nombre: arrendatario.nombre,
          estadoPago: calcularEstadoPago(
            fechaPagoVig,
            hoy,
            mesActual,
            anioActual,
            mesActualPagado,
            deudaVencida
          ),
          diasRestantes: calcularDiasParaProximoPago(fechaPagoVig, hoy, mesActualPagado, primerDeuda),
          // Una prórroga permanente pendiente siempre cuenta; una temporal del mes
          // actual solo si ese mes aún no está pagado (si ya pagó, es irrelevante).
          tieneProrroga: arrendatario.prorrogas.some(
            (p) => p.tipo === "permanente" || !mesActualPagado
          ),
        },
      };
    });
    return { piso, habitaciones };
  });
}

export default async function HabitacionGrid() {
  const pisos = await getHabitaciones();

  // Ocupación total: se deriva de la misma grilla, sin consultas extra.
  const totalHabitaciones = pisos.reduce((s, p) => s + p.habitaciones.length, 0);
  const ocupadas = pisos.reduce(
    (s, p) => s + p.habitaciones.filter((h) => h.estado === "activo").length,
    0
  );

  return (
    <div className="space-y-6">
      {/* Ocupación */}
      <div className="flex items-baseline gap-2 text-sm">
        <span className="font-semibold text-gray-900">
          {ocupadas} de {totalHabitaciones} ocupadas
        </span>
        <span className="text-gray-500">
          · {totalHabitaciones - ocupadas} libres
        </span>
      </div>

      {/* Leyenda */}
      <div className="flex flex-wrap gap-4 text-sm text-gray-600">
        <span className="flex items-center gap-1.5">
          <span className="w-3 h-3 rounded-full bg-green-500 inline-block" /> Al día
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-3 h-3 rounded-full bg-yellow-500 inline-block" /> Por vencer
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-yellow-400 inline-block" /> Prórroga
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-3 h-3 rounded-full bg-red-500 inline-block" /> Vencido
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-3 h-3 rounded-full bg-gray-400 inline-block" /> Libre
        </span>
      </div>

      {pisos.map(({ piso, habitaciones }) => (
        <div key={piso}>
          <h2 className="text-sm font-semibold text-gray-500 uppercase tracking-wide mb-2">
            Piso {piso}
          </h2>
          <div className="grid grid-cols-4 sm:grid-cols-5 gap-2.5">
            {habitaciones.map((h) => (
              <HabitacionCard key={`${h.piso}-${h.numero}`} habitacion={h} />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
