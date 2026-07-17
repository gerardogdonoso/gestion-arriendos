// API: POST /api/prorrogas — registrar prórroga temporal o permanente
// BRD: PR-003, PR-ALT-002, PR-ALT-003, RN-004, RN-005 | SPEC §4.8

import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import {
  calcularPenalizacion,
  calcularDiasPenalizacion,
  obtenerFechaAncla,
} from "@/lib/negocio/penalizacion";
import { ymdEnChile, ultimoMesConDeuda } from "@/lib/negocio/semaforo";

/** Parse YYYY-MM-DD como mediodía local para evitar saltos de zona horaria. */
function parseFechaLocal(iso: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return null;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  const dt = new Date(y, mo - 1, d, 12, 0, 0, 0);
  if (
    dt.getFullYear() !== y ||
    dt.getMonth() !== mo - 1 ||
    dt.getDate() !== d
  ) {
    return null;
  }
  return dt;
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { arrendatarioId, tipo, nuevaFechaPago } = body as {
      arrendatarioId?: number;
      tipo?: string;
      nuevaFechaPago?: string;
    };

    if (!arrendatarioId || !tipo || !nuevaFechaPago) {
      return NextResponse.json(
        { error: "Faltan campos requeridos: arrendatarioId, tipo, nuevaFechaPago" },
        { status: 400 }
      );
    }

    if (tipo !== "temporal" && tipo !== "permanente") {
      return NextResponse.json(
        { error: "Tipo debe ser 'temporal' o 'permanente'" },
        { status: 400 }
      );
    }

    const fechaNueva = parseFechaLocal(nuevaFechaPago);
    if (!fechaNueva) {
      return NextResponse.json(
        { error: "La fecha debe tener formato YYYY-MM-DD válido" },
        { status: 400 }
      );
    }

    const hoy = new Date();
    const hoyMedia = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate(), 0, 0, 0, 0);
    if (fechaNueva.getTime() < hoyMedia.getTime()) {
      return NextResponse.json(
        { error: "La nueva fecha de pago no puede ser anterior a hoy" },
        { status: 400 }
      );
    }

    const arrendatario = await prisma.arrendatario.findUnique({
      where: { id: Number(arrendatarioId) },
      include: {
        prorrogas: true,
        pagosMensuales: { select: { mes: true, anio: true } },
      },
    });
    if (!arrendatario) {
      return NextResponse.json(
        { error: "Arrendatario no encontrado" },
        { status: 404 }
      );
    }

    let deudaPenalizacion: number | null = null;
    let ultimoImpago: { mes: number; anio: number } | null = null;

    if (tipo === "permanente") {
      const ancla = obtenerFechaAncla(
        new Date(arrendatario.fechaEntrada),
        arrendatario.fechaPagoOrig,
        arrendatario.prorrogas.map((p) => ({
          tipo: p.tipo,
          penalizacionPagada: p.penalizacionPagada,
          nuevaFechaPago: p.nuevaFechaPago,
          createdAt: p.createdAt,
        }))
      );
      // Penalización = días que se corre el día de pago (RN-004), independiente
      // de si el mes está pagado o impago (la deuda mensual es un registro aparte, RN-006).
      const dias = calcularDiasPenalizacion(ancla, fechaNueva);
      deudaPenalizacion =
        dias > 0
          ? Math.round(calcularPenalizacion(arrendatario.monto, dias))
          : 0;

      // El último mes impago se calcula aparte: al registrar la prórroga se salda
      // (ver más abajo). NO afecta el cálculo de la penalización.
      const { mes: mesActual, anio: anioActual } = ymdEnChile(hoy);
      ultimoImpago = ultimoMesConDeuda(
        arrendatario.pagosMensuales,
        arrendatario.fechaEntrada,
        mesActual,
        anioActual
      );
    }

    // Mes/año derivados de la fecha (sirven al cálculo de fechaPagoVig mensual)
    const mesFecha = fechaNueva.getMonth() + 1;
    const anioFecha = fechaNueva.getFullYear();

    const result = await prisma.$transaction(async (tx) => {
      const prorroga = await tx.prorroga.create({
        data: {
          arrendatarioId: Number(arrendatarioId),
          tipo,
          nuevaFechaPago: fechaNueva,
          mes: mesFecha,
          anio: anioFecha,
          deudaPenalizacion,
          penalizacionPagada: false,
        },
      });

      if (tipo === "permanente") {
        await tx.arrendatario.update({
          where: { id: Number(arrendatarioId) },
          data: { fechaPagoVig: fechaNueva.getDate() },
        });

        // Si había un mes impago anterior, marcarlo como pagado automáticamente.
        // La multa (deudaPenalizacion) es el costo contable del cambio de fecha;
        // el mes impago queda saldado a través de la prórroga.
        if (ultimoImpago) {
          await tx.pagoMensual.upsert({
            where: {
              arrendatarioId_mes_anio: {
                arrendatarioId: Number(arrendatarioId),
                mes: ultimoImpago.mes,
                anio: ultimoImpago.anio,
              },
            },
            update: { confirmadoEn: new Date(), monto: arrendatario.monto },
            create: {
              arrendatarioId: Number(arrendatarioId),
              mes: ultimoImpago.mes,
              anio: ultimoImpago.anio,
              monto: arrendatario.monto,
              confirmadoEn: new Date(),
            },
          });
        }
      }

      return prorroga;
    });

    return NextResponse.json(
      {
        data: {
          id: result.id,
          deudaPenalizacion: result.deudaPenalizacion,
        },
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("[POST /api/prorrogas]", error);
    return NextResponse.json(
      { error: "Error al registrar prórroga" },
      { status: 500 }
    );
  }
}
