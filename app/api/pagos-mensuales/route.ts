// API: POST /api/pagos-mensuales — confirmar pago del mes
// Paga todos los meses que los abonos del ciclo alcancen a cubrir (FIFO: más antiguo primero).

import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { abonosDelCiclo } from "@/lib/negocio/abonos";
import { mesesImpagosLista } from "@/lib/negocio/semaforo";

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
      include: {
        abonos: { select: { monto: true, createdAt: true } },
        pagosMensuales: { select: { confirmadoEn: true, mes: true, anio: true } },
      },
    });
    if (!arrendatario) {
      return NextResponse.json({ error: "Arrendatario no encontrado" }, { status: 404 });
    }

    // Calcular total de abonos del ciclo actual.
    const totalAbonos = abonosDelCiclo(arrendatario.abonos, arrendatario.pagosMensuales)
      .reduce((s, a) => s + a.monto, 0);

    // Sin abonos: FIFO — confirmar el mes más antiguo impago primero.
    if (totalAbonos === 0) {
      const meses = mesesImpagosLista(
        arrendatario.pagosMensuales,
        arrendatario.fechaEntrada,
        mesNum,
        anioNum
      );
      if (meses.length === 0) {
        return NextResponse.json(
          { error: "No hay meses pendientes de pago" },
          { status: 409 }
        );
      }
      const { mes: m, anio: a } = meses[0]; // más antiguo primero
      const ahora = new Date();
      const pago = await prisma.pagoMensual.upsert({
        where: {
          arrendatarioId_mes_anio: {
            arrendatarioId: Number(arrendatarioId),
            mes: m,
            anio: a,
          },
        },
        update: { confirmadoEn: ahora, monto: arrendatario.monto },
        create: {
          arrendatarioId: Number(arrendatarioId),
          mes: m,
          anio: a,
          monto: arrendatario.monto,
          confirmadoEn: ahora,
        },
      });
      return NextResponse.json(
        { data: { ids: [pago.id], mesesPagados: [{ mes: m, anio: a }] } },
        { status: 201 }
      );
    }

    // Con abonos insuficientes: bloquear.
    if (totalAbonos < arrendatario.monto) {
      return NextResponse.json(
        { error: "Abonos insuficientes para cubrir un mes completo" },
        { status: 422 }
      );
    }

    // Con abonos suficientes: FIFO — pagar todos los meses que alcance.
    const meses = mesesImpagosLista(
      arrendatario.pagosMensuales,
      arrendatario.fechaEntrada,
      mesNum,
      anioNum
    );

    let saldo = totalAbonos;
    const mesesAPagar = meses.filter(() => {
      if (saldo >= arrendatario.monto) {
        saldo -= arrendatario.monto;
        return true;
      }
      return false;
    });

    if (mesesAPagar.length === 0) {
      return NextResponse.json(
        { error: "No hay meses pendientes de pago" },
        { status: 409 }
      );
    }

    const ahora = new Date();
    const pagos = await prisma.$transaction(
      mesesAPagar.map(({ mes: m, anio: a }) =>
        prisma.pagoMensual.upsert({
          where: {
            arrendatarioId_mes_anio: {
              arrendatarioId: Number(arrendatarioId),
              mes: m,
              anio: a,
            },
          },
          update: { confirmadoEn: ahora, monto: arrendatario.monto },
          create: {
            arrendatarioId: Number(arrendatarioId),
            mes: m,
            anio: a,
            monto: arrendatario.monto,
            confirmadoEn: ahora,
          },
        })
      )
    );

    return NextResponse.json({ data: { ids: pagos.map((p) => p.id), mesesPagados: mesesAPagar } }, { status: 201 });
  } catch (error) {
    console.error("[POST /api/pagos-mensuales]", error);
    return NextResponse.json({ error: "Error al confirmar pago" }, { status: 500 });
  }
}
