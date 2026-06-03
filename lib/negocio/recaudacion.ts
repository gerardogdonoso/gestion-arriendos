// Cálculo de recaudación anual + desglose mensual
// BRD: PR-006, DA-014, DA-015, DA-016, CE-004, CA-006 | SPEC §4.9
// Recaudación = PagosMensuales confirmados (no suma de abonos)

import { prisma } from "@/lib/db";

export type DetalleArrendatario = {
  arrendatarioId: number;
  nombre: string;
  piso: number;
  habitacion: number;
  monto: number;
  pagado: boolean;
  estado: "pagado" | "pendiente" | "vencido";
};

const PRIORIDAD_ESTADO: Record<DetalleArrendatario["estado"], number> = {
  vencido: 0,
  pagado: 1,
  pendiente: 2,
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
  totalAnual: number;
  totalMesActual: number;
  pendienteMesActual: number;
  esperadoMesActual: number;
  meses: MesRecaudacion[];
};

export async function calcularRecaudacion(anio: number): Promise<RecaudacionData> {
  const hoy = new Date();
  const mesActual = anio === hoy.getFullYear() ? hoy.getMonth() + 1 : 12;
  const diaHoy = hoy.getDate();

  const arrendatarios = await prisma.arrendatario.findMany({
    include: {
      pagosMensuales: { where: { anio } },
    },
  });

  const meses: MesRecaudacion[] = [];
  let totalAnual = 0;

  for (let mes = 1; mes <= mesActual; mes++) {
    let recaudadoMes = 0;
    let esperadoMes = 0;
    const detalle: DetalleArrendatario[] = [];

    for (const arr of arrendatarios) {
      const finMes = new Date(anio, mes, 0);
      if (new Date(arr.fechaEntrada) > finMes) continue;

      if (arr.estado === "baja") {
        if (new Date(arr.updatedAt) <= finMes) continue;
      }

      const pagoMes = arr.pagosMensuales.find((p) => p.mes === mes);
      const pagado = !!pagoMes;
      const montoMes = pagoMes?.monto ?? arr.monto;

      esperadoMes += arr.monto;
      if (pagado) recaudadoMes += montoMes;

      // Estado semáforo basado en PagoMensual + fecha de vencimiento
      let estado: DetalleArrendatario["estado"];
      if (pagado) {
        estado = "pagado";
      } else if (mes < mesActual || (mes === mesActual && diaHoy >= arr.fechaPagoVig)) {
        estado = "vencido";
      } else {
        estado = "pendiente";
      }

      detalle.push({
        arrendatarioId: arr.id,
        nombre: arr.nombre,
        piso: arr.piso,
        habitacion: arr.habitacion,
        monto: arr.monto,
        pagado,
        estado,
      });
    }

    detalle.sort((a, b) => {
      const pr = PRIORIDAD_ESTADO[a.estado] - PRIORIDAD_ESTADO[b.estado];
      if (pr !== 0) return pr;
      if (a.piso !== b.piso) return a.piso - b.piso;
      return a.habitacion - b.habitacion;
    });

    const pendienteMes = Math.max(0, esperadoMes - recaudadoMes);
    const porcentaje = esperadoMes > 0 ? Math.round((recaudadoMes / esperadoMes) * 100) : 0;

    meses.push({ mes, recaudado: recaudadoMes, pendiente: pendienteMes, porcentaje, detalle });
    totalAnual += recaudadoMes;
  }

  const mesActualData = meses.find((m) => m.mes === mesActual);

  const recaudadoMesActual = mesActualData?.recaudado ?? 0;
  const pendienteMesActual = mesActualData?.pendiente ?? 0;

  return {
    anio,
    totalAnual,
    totalMesActual: recaudadoMesActual,
    pendienteMesActual,
    esperadoMesActual: recaudadoMesActual + pendienteMesActual,
    meses,
  };
}
