// API: POST /api/abonos — registrar plata recibida
// Abono = dinero que llegó, sin referencia a mes. Solo fecha y monto.

import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { LIMITES } from "@/lib/validaciones/limites";
import { abonosDelCiclo } from "@/lib/negocio/abonos";
import { ymdEnChile, contarMesesImpagos } from "@/lib/negocio/semaforo";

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
      include: {
        abonos: { select: { monto: true, createdAt: true } },
        pagosMensuales: { select: { confirmadoEn: true, mes: true, anio: true } },
      },
    });
    if (!arrendatario) {
      return NextResponse.json({ error: "Arrendatario no encontrado" }, { status: 404 });
    }
    if (arrendatario.estado === "baja") {
      return NextResponse.json({ error: "Arrendatario dado de baja" }, { status: 409 });
    }

    // Cupo dinámico: se expande según los meses sin PagoMensual confirmado.
    const { mes: mesActual, anio: anioActual } = ymdEnChile(new Date());
    const mesesImpagos = contarMesesImpagos(
      arrendatario.pagosMensuales,
      arrendatario.fechaEntrada,
      mesActual,
      anioActual
    );
    const cupoMaximo = arrendatario.monto * Math.max(1, mesesImpagos);

    const disponibles = abonosDelCiclo(arrendatario.abonos, arrendatario.pagosMensuales)
      .reduce((s, a) => s + a.monto, 0);

    if (disponibles + montoNum > cupoMaximo) {
      const espacio = cupoMaximo - disponibles;
      if (espacio <= 0) {
        return NextResponse.json(
          { error: `Ya hay $${disponibles.toLocaleString("es-CL")} disponibles. No puedes agregar más hasta confirmar los meses pendientes.` },
          { status: 422 }
        );
      }
      return NextResponse.json(
        { error: `El abono excede el cupo disponible. Máximo que puedes ingresar: $${espacio.toLocaleString("es-CL")}` },
        { status: 422 }
      );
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
