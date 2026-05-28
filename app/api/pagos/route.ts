// API: POST /api/pagos — registrar abono
// API: PUT /api/pagos/[id] — editar abono (no eliminar)
// BRD: PR-002, PR-ALT-001, RN-011, RN-012, RN-013 | SPEC §4.6

import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { validarMesPago, validarSobrepago } from "@/lib/validaciones/pagos";
import { LIMITES, anioMax } from "@/lib/validaciones/limites";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { arrendatarioId, mes, anio, monto, fechaAbono } = body;

    if (!arrendatarioId || !mes || !anio || !monto || !fechaAbono) {
      return NextResponse.json(
        { error: "Todos los campos son requeridos" },
        { status: 400 }
      );
    }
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
    const anioNum = Number(anio);
    if (anioNum < LIMITES.ANIO_MIN || anioNum > anioMax()) {
      return NextResponse.json(
        { error: "Año fuera de rango válido" },
        { status: 400 }
      );
    }
    const mesNum = Number(mes);
    if (mesNum < LIMITES.MES_MIN || mesNum > LIMITES.MES_MAX) {
      return NextResponse.json(
        { error: "Mes inválido" },
        { status: 400 }
      );
    }

    // RN-011: no se pueden registrar pagos de meses futuros
    const validacion = validarMesPago(mesNum, anioNum);
    if (!validacion.valido) {
      return NextResponse.json({ error: validacion.error }, { status: 422 });
    }

    // Verificar que el arrendatario existe
    const arrendatario = await prisma.arrendatario.findUnique({
      where: { id: Number(arrendatarioId) },
    });
    if (!arrendatario) {
      return NextResponse.json(
        { error: "Arrendatario no encontrado" },
        { status: 404 }
      );
    }

    // RN-017: bloquear sobrepago
    const abonosDelMes = await prisma.pago.findMany({
      where: { arrendatarioId: Number(arrendatarioId), mes: mesNum, anio: anioNum },
      select: { monto: true },
    });
    const totalAbonadoActual = abonosDelMes.reduce((s, p) => s + p.monto, 0);
    const valSobrepago = validarSobrepago(montoNum, arrendatario.monto, totalAbonadoActual);
    if (!valSobrepago.valido) {
      return NextResponse.json({ error: valSobrepago.error }, { status: 422 });
    }

    const pago = await prisma.pago.create({
      data: {
        arrendatarioId: Number(arrendatarioId),
        mes: Number(mes),
        anio: Number(anio),
        monto: Number(monto),
        fechaAbono: new Date(fechaAbono),
      },
    });

    return NextResponse.json({ data: { id: pago.id } }, { status: 201 });
  } catch (error) {
    console.error("[POST /api/pagos]", error);
    return NextResponse.json(
      { error: "Error al registrar pago" },
      { status: 500 }
    );
  }
}
