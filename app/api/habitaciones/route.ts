// API: GET /api/habitaciones
// Estado de las 20 habitaciones para la vista general (PR-007, CE-001)
// SPEC §4.1 | BRD: DA-010, CE-001

import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { calcularEstadoPago, calcularDiasRestantes } from "@/lib/negocio/semaforo";
import { obtenerFechaPagoVigente } from "@/lib/negocio/prorroga";

const TOTAL_HABITACIONES = 20;

export async function GET() {
  try {
    const hoy = new Date();
    const mesActual = hoy.getMonth() + 1;
    const anioActual = hoy.getFullYear();

    // 1. Obtener todos los arrendatarios activos con sus pagos del mes actual y prórrogas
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

    // 2. Indexar por número de habitación para lookup O(1)
    const porHabitacion = new Map(
      arrendatarios.map((a) => [a.habitacion, a])
    );

    // 3. Construir array de 20 habitaciones
    const habitaciones = Array.from({ length: TOTAL_HABITACIONES }, (_, i) => {
      const numero = i + 1;
      const arrendatario = porHabitacion.get(numero);

      if (!arrendatario) {
        return { numero, estado: "libre" as const };
      }

      // Determinar fecha de pago vigente considerando prórroga temporal del mes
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

      // Calcular total abonado este mes
      const totalAbonado = arrendatario.pagos.reduce(
        (sum, p) => sum + p.monto,
        0
      );

      const estadoPago = calcularEstadoPago(
        arrendatario.monto,
        totalAbonado,
        fechaPagoVig,
        hoy,
        mesActual,
        anioActual
      );

      const diasRestantes = calcularDiasRestantes(fechaPagoVig, hoy);

      return {
        numero,
        estado: "activo" as const,
        arrendatario: {
          id: arrendatario.id,
          nombre: arrendatario.nombre,
          estadoPago,
          diasRestantes,
        },
      };
    });

    return NextResponse.json({ data: habitaciones });
  } catch (error) {
    console.error("[GET /api/habitaciones]", error);
    return NextResponse.json(
      { error: "Error al obtener habitaciones" },
      { status: 500 }
    );
  }
}
