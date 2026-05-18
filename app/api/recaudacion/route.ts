// API: GET /api/recaudacion — resumen anual + desglose mensual
// BRD: PR-006, DA-014, DA-015, DA-016, CE-004, CA-006 | SPEC §4.9

import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const anioParam = searchParams.get("anio");
    const hoy = new Date();
    const anio = anioParam ? Number(anioParam) : hoy.getFullYear();
    const mesActual = anio === hoy.getFullYear() ? hoy.getMonth() + 1 : 12;

    // 1. Obtener todos los arrendatarios con sus pagos del año
    const arrendatarios = await prisma.arrendatario.findMany({
      include: {
        pagos: {
          where: { anio },
          orderBy: [{ mes: "asc" }],
        },
      },
    });

    // 2. Construir desglose por mes (enero hasta mes actual)
    const meses = [];
    let totalAnual = 0;

    for (let mes = 1; mes <= mesActual; mes++) {
      let recaudadoMes = 0;
      let esperadoMes = 0;
      const detalle = [];

      for (const arr of arrendatarios) {
        // Determinar si el arrendatario estaba "activo" ese mes
        // Criterio: fecha de entrada anterior o igual al fin del mes
        const finMes = new Date(anio, mes, 0);
        const fechaEntrada = new Date(arr.fechaEntrada);
        if (fechaEntrada > finMes) continue;

        // Si está dado de baja, omitir meses posteriores al updatedAt
        // (aproximación - no tenemos fecha exacta de baja)
        if (arr.estado === "baja") {
          const fechaBaja = new Date(arr.updatedAt);
          const inicioMes = new Date(anio, mes - 1, 1);
          if (fechaBaja < inicioMes) continue;
        }

        const abonosMes = arr.pagos.filter((p) => p.mes === mes);
        const totalAbonado = abonosMes.reduce((sum, p) => sum + p.monto, 0);

        recaudadoMes += totalAbonado;
        esperadoMes += arr.monto;

        const estadoArr =
          totalAbonado >= arr.monto
            ? "pagado"
            : totalAbonado > 0
              ? "parcial"
              : "impago";

        detalle.push({
          arrendatarioId: arr.id,
          nombre: arr.nombre,
          habitacion: arr.habitacion,
          monto: arr.monto,
          abonado: totalAbonado,
          estado: estadoArr as "pagado" | "parcial" | "impago",
        });
      }

      const pendienteMes = Math.max(0, esperadoMes - recaudadoMes);
      const porcentaje =
        esperadoMes > 0 ? Math.round((recaudadoMes / esperadoMes) * 100) : 0;

      meses.push({
        mes,
        recaudado: recaudadoMes,
        pendiente: pendienteMes,
        porcentaje,
        detalle,
      });

      totalAnual += recaudadoMes;
    }

    // Pendiente del mes actual (DA-016)
    const mesActualData = meses.find((m) => m.mes === mesActual);
    const pendienteMesActual = mesActualData?.pendiente ?? 0;

    return NextResponse.json({
      data: {
        anio,
        totalAnual,        // DA-014
        totalMesActual: mesActualData?.recaudado ?? 0,  // DA-015
        pendienteMesActual, // DA-016
        meses,
      },
    });
  } catch (error) {
    console.error("[GET /api/recaudacion]", error);
    return NextResponse.json(
      { error: "Error al obtener recaudación" },
      { status: 500 }
    );
  }
}
