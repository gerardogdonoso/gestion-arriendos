// API: PATCH /api/prorrogas/[id]/anular
// Anula una prórroga TEMPORAL: deja de estar vigente, no avisa y no reemplaza a otra, pero queda
// en el historial con la fecha en que se anuló. No se puede deshacer: si fue un error, se registra
// una prórroga nueva.
// BRD: RN-023, CB-018 | SPEC §4.7.ter | D-12

import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";

type Params = { params: Promise<{ id: string }> };

export async function PATCH(_req: Request, { params }: Params) {
  try {
    const { id } = await params;
    const prorrogaId = Number(id);
    if (!Number.isInteger(prorrogaId) || prorrogaId <= 0) {
      return NextResponse.json({ error: "Id de prórroga inválido" }, { status: 400 });
    }

    const prorroga = await prisma.prorroga.findUnique({ where: { id: prorrogaId } });
    if (!prorroga) {
      return NextResponse.json({ error: "Prórroga no encontrada" }, { status: 404 });
    }
    if (prorroga.tipo !== "temporal") {
      // La permanente cambió el día de pago y tiene multa: anularla exigiría recalcular ambos.
      return NextResponse.json(
        { error: "Solo se puede anular una prórroga temporal" },
        { status: 400 }
      );
    }
    if (prorroga.anuladaEn) {
      return NextResponse.json({ error: "La prórroga ya estaba anulada" }, { status: 409 });
    }

    // `anuladaEn: null` en el where: si dos pedidos llegan a la vez, solo uno la anula.
    const { count } = await prisma.prorroga.updateMany({
      where: { id: prorrogaId, anuladaEn: null },
      data: { anuladaEn: new Date() },
    });
    if (count === 0) {
      return NextResponse.json({ error: "La prórroga ya estaba anulada" }, { status: 409 });
    }

    return NextResponse.json({ data: { id: prorrogaId } });
  } catch (error) {
    console.error("[PATCH /api/prorrogas/[id]/anular]", error);
    return NextResponse.json({ error: "Error al anular la prórroga" }, { status: 500 });
  }
}
