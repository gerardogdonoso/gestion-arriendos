// API: PUT /api/pagos/[id] — editar abono (NO se permite DELETE)
// BRD: RN-013 (los pagos solo se pueden editar) | SPEC §4.7

import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { validarMesPago } from "@/lib/validaciones/pagos";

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

    // Si cambia el mes/año → revalidar RN-011 (no futuro)
    const mesFinal = mes !== undefined ? Number(mes) : pagoActual.mes;
    const anioFinal = anio !== undefined ? Number(anio) : pagoActual.anio;
    const validacion = validarMesPago(mesFinal, anioFinal);
    if (!validacion.valido) {
      return NextResponse.json({ error: validacion.error }, { status: 422 });
    }

    if (monto !== undefined && monto <= 0) {
      return NextResponse.json(
        { error: "El monto debe ser mayor a 0" },
        { status: 400 }
      );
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
