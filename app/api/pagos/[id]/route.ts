// API: PUT /api/pagos/[id] — editar abono (NO se permite DELETE)
// BRD: RN-013 (los pagos solo se pueden editar) | SPEC §4.7

import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { validarMesPago, validarSobrepago } from "@/lib/validaciones/pagos";
import { LIMITES, anioMax } from "@/lib/validaciones/limites";

type Params = { params: Promise<{ id: string }> };

export async function PUT(request: Request, { params }: Params) {
  try {
    const { id } = await params;
    const pagoId = Number(id);
    const body = await request.json();
    const { monto, fechaAbono, mes, anio } = body;

    const pagoActual = await prisma.pago.findUnique({ where: { id: pagoId } });
    if (!pagoActual) {
      return NextResponse.json({ error: "Pago no encontrado" }, { status: 404 });
    }

    // Si cambia el mes/año → revalidar RN-011 (no futuro) + bounds
    const mesFinal = mes !== undefined ? Number(mes) : pagoActual.mes;
    const anioFinal = anio !== undefined ? Number(anio) : pagoActual.anio;
    if (mesFinal < LIMITES.MES_MIN || mesFinal > LIMITES.MES_MAX) {
      return NextResponse.json({ error: "Mes inválido" }, { status: 400 });
    }
    if (anioFinal < LIMITES.ANIO_MIN || anioFinal > anioMax()) {
      return NextResponse.json({ error: "Año fuera de rango válido" }, { status: 400 });
    }
    const validacion = validarMesPago(mesFinal, anioFinal);
    if (!validacion.valido) {
      return NextResponse.json({ error: validacion.error }, { status: 422 });
    }

    if (monto !== undefined) {
      const montoNum = Number(monto);
      if (montoNum <= 0) {
        return NextResponse.json(
          { error: "El monto debe ser mayor a 0" },
          { status: 400 }
        );
      }
      if (montoNum > LIMITES.MONTO_MAX) {
        return NextResponse.json(
          { error: "El monto excede el máximo permitido" },
          { status: 400 }
        );
      }
    }

    // RN-017: bloquear sobrepago en el destino (considera mes/anio finales y
    // excluye el propio pago del total previo para no contarlo dos veces).
    const montoFinal = monto !== undefined ? Number(monto) : pagoActual.monto;
    const arrendatario = await prisma.arrendatario.findUnique({
      where: { id: pagoActual.arrendatarioId },
    });
    if (arrendatario) {
      const otrosAbonos = await prisma.pago.findMany({
        where: {
          arrendatarioId: arrendatario.id,
          mes: mesFinal,
          anio: anioFinal,
          NOT: { id: pagoId },
        },
        select: { monto: true },
      });
      const totalSinEste = otrosAbonos.reduce((s, p) => s + p.monto, 0);
      const valSobrepago = validarSobrepago(montoFinal, arrendatario.monto, totalSinEste);
      if (!valSobrepago.valido) {
        return NextResponse.json({ error: valSobrepago.error }, { status: 422 });
      }
    }

    const actualizado = await prisma.pago.update({
      where: { id: pagoId },
      data: {
        ...(monto !== undefined && { monto: Number(monto) }),
        ...(fechaAbono !== undefined && { fechaAbono: new Date(fechaAbono) }),
        ...(mes !== undefined && { mes: Number(mes) }),
        ...(anio !== undefined && { anio: Number(anio) }),
      },
    });

    return NextResponse.json({ data: { id: actualizado.id } });
  } catch (error) {
    console.error("[PUT /api/pagos/[id]]", error);
    return NextResponse.json(
      { error: "Error al actualizar pago" },
      { status: 500 }
    );
  }
}
