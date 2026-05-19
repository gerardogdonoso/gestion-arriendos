// Cálculo de recaudación anual + desglose mensual
// BRD: PR-006, DA-014, DA-015, DA-016, CE-004, CA-006 | SPEC §4.9
// Fuente de verdad: docs/BRD.md §6

import { prisma } from "@/lib/db";

export type DetalleArrendatario = {
  arrendatarioId: number;
  nombre: string;
  piso: number;
  habitacion: number;
  monto: number;
  abonado: number;
  estado: "pagado" | "parcial" | "impago";
};

// Orden de prioridad para mostrar el detalle: pendientes primero.
const PRIORIDAD_ESTADO: Record<DetalleArrendatario["estado"], number> = {
  impago: 0,
  parcial: 1,
  pagado: 2,
};

export type MesRecaudacion = {
  mes: number;
  recaudado: number;
  pendiente: number;
  porcentaje: number;
  detalle: DetalleArrendatario[];
};

export type RecaudacionData = {
  anio: number;
  totalAnual: number;       // DA-014
  totalMesActual: number;   // DA-015
  pendienteMesActual: number; // DA-016
  meses: MesRecaudacion[];
};

/**
 * Calcula la recaudación anual con desglose mensual y por arrendatario.
 * Consulta la BD directamente — pensada para ser llamada desde Server Components
 * o desde API routes sin pasar por fetch interno (anti-pattern en Vercel).
 */
export async function calcularRecaudacion(anio: number): Promise<RecaudacionData> {
  const hoy = new Date();
  const mesActual = anio === hoy.getFullYear() ? hoy.getMonth() + 1 : 12;

  const arrendatarios = await prisma.arrendatario.findMany({
    include: {
      pagos: {
        where: { anio },
        orderBy: [{ mes: "asc" }],
      },
    },
  });

  const meses: MesRecaudacion[] = [];
  let totalAnual = 0;

  for (let mes = 1; mes <= mesActual; mes++) {
    let recaudadoMes = 0;
    let esperadoMes = 0;
    const detalle: DetalleArrendatario[] = [];

    for (const arr of arrendatarios) {
      // Solo cuenta si su fecha de entrada es <= fin de mes
      const finMes = new Date(anio, mes, 0);
      const fechaEntrada = new Date(arr.fechaEntrada);
      if (fechaEntrada > finMes) continue;

      // Si está dado de baja, omitir desde el mes de la baja en adelante.
      // (Antes solo se omitían meses estrictamente posteriores al de la baja,
      // lo que dejaba al tenant pendiente en su propio mes de baja.)
      if (arr.estado === "baja") {
        const fechaBaja = new Date(arr.updatedAt);
        const finMes = new Date(anio, mes, 0); // último día del mes evaluado
        if (fechaBaja <= finMes) continue;
      }

      const abonosMes = arr.pagos.filter((p) => p.mes === mes);
      const totalAbonado = abonosMes.reduce((sum, p) => sum + p.monto, 0);

      recaudadoMes += totalAbonado;
      esperadoMes += arr.monto;

      const estadoArr: "pagado" | "parcial" | "impago" =
        totalAbonado >= arr.monto
          ? "pagado"
          : totalAbonado > 0
            ? "parcial"
            : "impago";

      detalle.push({
        arrendatarioId: arr.id,
        nombre: arr.nombre,
        piso: arr.piso,
        habitacion: arr.habitacion,
        monto: arr.monto,
        abonado: totalAbonado,
        estado: estadoArr,
      });
    }

    // Ordenar: pendientes primero (impago → parcial → pagado),
    // dentro del mismo estado por piso/habitación
    detalle.sort((a, b) => {
      const pr = PRIORIDAD_ESTADO[a.estado] - PRIORIDAD_ESTADO[b.estado];
      if (pr !== 0) return pr;
      if (a.piso !== b.piso) return a.piso - b.piso;
      return a.habitacion - b.habitacion;
    });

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

  const mesActualData = meses.find((m) => m.mes === mesActual);

  return {
    anio,
    totalAnual,
    totalMesActual: mesActualData?.recaudado ?? 0,
    pendienteMesActual: mesActualData?.pendiente ?? 0,
    meses,
  };
}
