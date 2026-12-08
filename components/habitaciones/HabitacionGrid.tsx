// Grilla de habitaciones por piso — Server Component
// BRD: PR-007, CE-001 | SPEC §3.1

import HabitacionCard from "./HabitacionCard";
import { prisma } from "@/lib/db";
import { calcularEstadoPago, calcularDiasParaProximoPago, tieneDeudaVencida, primerMesConDeuda } from "@/lib/negocio/semaforo";
import { PISOS } from "@/lib/negocio/habitaciones";
import { prorrogaVigente } from "@/lib/negocio/estado-prorroga";
import { ymdEnChile } from "@/lib/negocio/semaforo";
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
    /** Prórroga vigente (RN-023): día y mes de su fecha, en hora de Chile. null = ninguna. */
    prorroga: { tipo: string; dia: number; mes: number } | null;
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
      // TODAS sus prórrogas: hace falta ver las posteriores para saber si una quedó reemplazada.
      prorrogas: {
        select: {
          id: true,
          tipo: true,
          nuevaFechaPago: true,
          createdAt: true,
          anuladaEn: true,
          penalizacionPagada: true,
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
          // RN-023: el círculo violeta se ve mientras la prórroga esté vigente. Se va sola cuando se paga
          // el mes de su fecha, cuando la fecha pasa sin pago, si se anula o si otra la reemplaza.
          prorroga: (() => {
            const p = prorrogaVigente(arrendatario.prorrogas, arrendatario.pagosMensuales, hoy);
            if (!p) return null;
            const f = ymdEnChile(p.nuevaFechaPago);
            return { tipo: p.tipo, dia: f.dia, mes: f.mes };
          })(),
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

      {/* Leyenda — gap-3: a 375 px de ancho las 4 entradas caben en una línea (medido el 2026-12-08: 336 de 343 px
          con un círculo de 20 px en «Prórroga»; el punto de 12 px que quedó ocupa 8 px menos) */}
      <div className="flex flex-wrap gap-3 text-sm text-gray-600">
        <span className="flex items-center gap-1.5">
          <span className="w-3 h-3 rounded-full bg-green-500 inline-block" /> Al día
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-3 h-3 rounded-full bg-yellow-500 inline-block" /> Por vencer
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-3 h-3 rounded-full bg-red-500 inline-block" /> Vencido
        </span>
        {/* Sin «Libre»: la tarjeta libre ya dice «Libre» (pedido del dueño, 2026-12-08) */}
        <span className="flex items-center gap-1.5">
          {/* Sin número: cada prórroga tiene su propio día (lo muestra el círculo de la habitación) */}
          <span className="w-3 h-3 rounded-full bg-violet-600 inline-block" /> Prórroga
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
