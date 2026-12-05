// API: PUT /api/abonos/[id] — editar abono
// API: DELETE /api/abonos/[id] — eliminar abono

import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { LIMITES } from "@/lib/validaciones/limites";
import { creditoDisponible } from "@/lib/negocio/abonos";
import { ymdEnChile, contarMesesImpagos } from "@/lib/negocio/semaforo";

type Params = { params: Promise<{ id: string }> };

export async function PUT(request: Request, { params }: Params) {
  try {
    const { id } = await params;
    const abonoId = Number(id);
    const body = await request.json();
    const { monto, fechaAbono } = body;

    const abonoActual = await prisma.abono.findUnique({ where: { id: abonoId } });
    if (!abonoActual) {
      return NextResponse.json({ error: "Abono no encontrado" }, { status: 404 });
    }

    if (monto !== undefined) {
      const montoNum = Number(monto);
      if (montoNum <= 0) {
        return NextResponse.json({ error: "El monto debe ser mayor a 0" }, { status: 400 });
      }
      if (montoNum > LIMITES.MONTO_MAX) {
        return NextResponse.json({ error: "El monto excede el máximo permitido" }, { status: 400 });
      }

      // Validar cupo dinámico al editar: excluir el monto actual del abono y recalcular.
      const arrendatario = await prisma.arrendatario.findUnique({
        where: { id: abonoActual.arrendatarioId },
        include: {
          abonos: { select: { id: true, monto: true, createdAt: true } },
          pagosMensuales: { select: { confirmadoEn: true, mes: true, anio: true, monto: true } },
        },
      });
      if (arrendatario) {
        const { mes: mesActual, anio: anioActual } = ymdEnChile(new Date());
        const mesesImpagos = contarMesesImpagos(
          arrendatario.pagosMensuales,
          arrendatario.fechaEntrada,
          mesActual,
          anioActual
        );
        const cupoMaximo = arrendatario.monto * Math.max(1, mesesImpagos);
        // Crédito que quedaría con el abono ya editado (D-11: lo que sobró de pagos anteriores
        // sigue contando). Editar un abono viejo cambia ese sobrante, no el ciclo actual.
        const creditoSinActual = creditoDisponible(
          arrendatario.abonos.filter((a) => a.id !== abonoId),
          arrendatario.pagosMensuales
        );
        const creditoResultante = creditoDisponible(
          arrendatario.abonos.map((a) => (a.id === abonoId ? { ...a, monto: montoNum } : a)),
          arrendatario.pagosMensuales
        );

        if (creditoResultante > cupoMaximo) {
          const espacio = cupoMaximo - creditoSinActual;
          return NextResponse.json(
            { error: `El abono excede el cupo disponible. Máximo que puedes ingresar: $${Math.max(0, espacio).toLocaleString("es-CL")}` },
            { status: 422 }
          );
        }
      }
    }

    if (fechaAbono !== undefined) {
      const fecha = new Date(fechaAbono);
      if (isNaN(fecha.getTime())) {
        return NextResponse.json({ error: "Fecha inválida" }, { status: 400 });
      }
      if (fecha > new Date()) {
        return NextResponse.json({ error: "La fecha no puede ser futura" }, { status: 422 });
      }
    }

    const actualizado = await prisma.abono.update({
      where: { id: abonoId },
      data: {
        ...(monto !== undefined && { monto: Number(monto) }),
        ...(fechaAbono !== undefined && { fechaAbono: new Date(fechaAbono) }),
      },
    });

    return NextResponse.json({ data: { id: actualizado.id } });
  } catch (error) {
    console.error("[PUT /api/abonos/[id]]", error);
    return NextResponse.json({ error: "Error al actualizar abono" }, { status: 500 });
  }
}

export async function DELETE(_req: Request, { params }: Params) {
  try {
    const { id } = await params;
    const abonoId = Number(id);

    const abono = await prisma.abono.findUnique({ where: { id: abonoId } });
    if (!abono) {
      return NextResponse.json({ error: "Abono no encontrado" }, { status: 404 });
    }

    await prisma.abono.delete({ where: { id: abonoId } });
    return NextResponse.json({ data: { id: abonoId } });
  } catch (error) {
    console.error("[DELETE /api/abonos/[id]]", error);
    return NextResponse.json({ error: "Error al eliminar abono" }, { status: 500 });
  }
}
