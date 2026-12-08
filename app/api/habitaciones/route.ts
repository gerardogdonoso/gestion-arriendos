// API: GET /api/habitaciones
// Estado de las habitaciones para la vista general (PR-007, CE-001)

import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { calcularEstadoPago, calcularDiasRestantes, tieneDeudaVencida } from "@/lib/negocio/semaforo";
import { obtenerFechaPagoVigente } from "@/lib/negocio/prorroga";

const TOTAL_HABITACIONES = 20;

export async function GET() {
  try {
    const hoy = new Date();
    const mesActual = hoy.getMonth() + 1;
    const anioActual = hoy.getFullYear();

    const arrendatarios = await prisma.arrendatario.findMany({
      where: { estado: "activo" },
      include: {
        pagosMensuales: {},
        prorrogas: {
          where: {
            anuladaEn: null, // RN-023: una prórroga anulada no cuenta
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

    const habitaciones = Array.from({ length: TOTAL_HABITACIONES }, (_, i) => {
      const numero = i + 1;
      const arrendatario = porHabitacion.get(numero);

      if (!arrendatario) {
        return { numero, estado: "libre" as const };
      }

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

      const pagoConfirmado = arrendatario.pagosMensuales.some(
        (p) => p.mes === mesActual && p.anio === anioActual
      );
      const deudaVencida = tieneDeudaVencida(
        arrendatario.pagosMensuales,
        arrendatario.fechaEntrada,
        mesActual,
        anioActual
      );

      const estadoPago = calcularEstadoPago(
        fechaPagoVig,
        hoy,
        mesActual,
        anioActual,
        pagoConfirmado,
        deudaVencida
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
    return NextResponse.json({ error: "Error al obtener habitaciones" }, { status: 500 });
  }
}
