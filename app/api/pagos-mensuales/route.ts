// API: POST /api/pagos-mensuales — confirmar pago del mes
// El admin decide cuándo marcar un mes como pagado (puede usar abonos o pago directo).

import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { arrendatarioId, mes, anio } = body;

    if (!arrendatarioId || !mes || !anio) {
      return NextResponse.json({ error: "Todos los campos son requeridos" }, { status: 400 });
    }

    const mesNum = Number(mes);
    const anioNum = Number(anio);

    if (mesNum < 1 || mesNum > 12) {
      return NextResponse.json({ error: "Mes inválido" }, { status: 400 });
    }

    const arrendatario = await prisma.arrendatario.findUnique({
      where: { id: Number(arrendatarioId) },
    });
    if (!arrendatario) {
      return NextResponse.json({ error: "Arrendatario no encontrado" }, { status: 404 });
    }

    // upsert: si ya existe no falla, solo actualiza confirmadoEn
    const pago = await prisma.pagoMensual.upsert({
      where: {
        arrendatarioId_mes_anio: {
          arrendatarioId: Number(arrendatarioId),
          mes: mesNum,
          anio: anioNum,
        },
      },
      update: {
        confirmadoEn: new Date(),
        monto: arrendatario.monto,
      },
      create: {
        arrendatarioId: Number(arrendatarioId),
        mes: mesNum,
        anio: anioNum,
        monto: arrendatario.monto,
        confirmadoEn: new Date(),
      },
    });

    return NextResponse.json({ data: { id: pago.id } }, { status: 201 });
  } catch (error) {
    console.error("[POST /api/pagos-mensuales]", error);
    return NextResponse.json({ error: "Error al confirmar pago" }, { status: 500 });
  }
}
