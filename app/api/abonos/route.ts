// API: POST /api/abonos — registrar plata recibida
// Abono = dinero que llegó, sin referencia a mes. Solo fecha y monto.

import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { LIMITES } from "@/lib/validaciones/limites";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { arrendatarioId, monto, fechaAbono } = body;

    if (!arrendatarioId || !monto || !fechaAbono) {
      return NextResponse.json({ error: "Todos los campos son requeridos" }, { status: 400 });
    }

    const montoNum = Number(monto);
    if (montoNum <= 0) {
      return NextResponse.json({ error: "El monto debe ser mayor a 0" }, { status: 400 });
    }
    if (montoNum > LIMITES.MONTO_MAX) {
      return NextResponse.json({ error: "El monto excede el máximo permitido" }, { status: 400 });
    }

    const fecha = new Date(fechaAbono);
    if (isNaN(fecha.getTime())) {
      return NextResponse.json({ error: "Fecha inválida" }, { status: 400 });
    }
    if (fecha > new Date()) {
      return NextResponse.json({ error: "La fecha no puede ser futura" }, { status: 422 });
    }

    const arrendatario = await prisma.arrendatario.findUnique({
      where: { id: Number(arrendatarioId) },
    });
    if (!arrendatario) {
      return NextResponse.json({ error: "Arrendatario no encontrado" }, { status: 404 });
    }

    const abono = await prisma.abono.create({
      data: {
        arrendatarioId: Number(arrendatarioId),
        monto: montoNum,
        fechaAbono: fecha,
      },
    });

    return NextResponse.json({ data: { id: abono.id } }, { status: 201 });
  } catch (error) {
    console.error("[POST /api/abonos]", error);
    return NextResponse.json({ error: "Error al registrar abono" }, { status: 500 });
  }
}
