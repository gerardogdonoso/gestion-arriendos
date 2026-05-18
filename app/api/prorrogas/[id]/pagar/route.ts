// API: PATCH /api/prorrogas/[id]/pagar
// Marca la penalización de una prórroga como pagada (irreversible)
// BRD: RN-004 (actualizada), DA-013 | SPEC §4.x

import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";

type Params = { params: Promise<{ id: string }> };

export async function PATCH(_req: Request, { params }: Params) {
  try {
    const { id } = await params;
    const prorrogaId = Number(id);

    const prorroga = await prisma.prorroga.findUnique({
      where: { id: prorrogaId },
    });
    if (!prorroga) {
      return NextResponse.json({ error: "Prórroga no encontrada" }, { status: 404 });
    }
    if (prorroga.tipo !== "permanente") {
      return NextResponse.json(
        { error: "Solo las prórrogas permanentes tienen penalización" },
        { status: 400 }
      );
    }
    if (prorroga.penalizacionPagada) {
      return NextResponse.json(
        { error: "La penalización ya estaba marcada como pagada" },
        { status: 409 }
      );
    }

    const actualizada = await prisma.prorroga.update({
      where: { id: prorrogaId },
      data: { penalizacionPagada: true },
    });

    return NextResponse.json({ data: { id: actualizada.id } });
  } catch (error) {
    console.error("[PATCH /api/prorrogas/[id]/pagar]", error);
    return NextResponse.json(
      { error: "Error al marcar penalización como pagada" },
      { status: 500 }
    );
  }
}
