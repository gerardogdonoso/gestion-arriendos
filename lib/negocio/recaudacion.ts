// Cálculo de recaudación anual + desglose mensual
// BRD: PR-006, DA-014, DA-015, DA-016, CE-004, CA-006 | SPEC §4.9
// Recaudación = PagosMensuales confirmados (no suma de abonos: los abonos se
// consumen al confirmar el mes, sumarlos duplicaría el mismo dinero).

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

/** Forma mínima que necesita el cálculo (permite testear sin DB). */
export type ArrendatarioRecaudacion = {
  id: number;
  nombre: string;
  piso: number;
  habitacion: number;
  monto: number;
  estado: string;
  fechaEntrada: Date;
  fechaPagoVig: number;
  /** Fecha real de salida. Si es null (bajas antiguas), se cae a updatedAt. */
  fechaBaja: Date | null;
  updatedAt: Date;
  pagosMensuales: Array<{ mes: number; monto: number }>;
};

/**
 * Cálculo puro de recaudación (sin DB).
 *
 * Reglas de baja:
 * - Un mes YA CERRADO (con PagoMensual) siempre cuenta, aunque el arrendatario
 *   esté de baja: es plata realmente recibida y no puede desaparecer del histórico.
 * - Un mes cerrado de una baja vale lo REALMENTE recibido, no el monto teórico:
 *   si abonó 80.000 de 150.000 y se fue, lo esperado baja a 80.000 (pendiente 0).
 * - Los meses SIN pago posteriores a su salida no se esperan (se excluyen).
 */
export function computarRecaudacion(
  arrendatarios: ArrendatarioRecaudacion[],
  anio: number,
  hoy: Date
): RecaudacionData {
  const mesActual = anio === hoy.getFullYear() ? hoy.getMonth() + 1 : 12;
  const diaHoy = hoy.getDate();

  const meses: MesRecaudacion[] = [];
  let totalAnual = 0;

  for (let mes = 1; mes <= mesActual; mes++) {
    let recaudadoMes = 0;
    let esperadoMes = 0;
    const detalle: DetalleArrendatario[] = [];

    for (const arr of arrendatarios) {
      const finMes = new Date(anio, mes, 0);
      if (new Date(arr.fechaEntrada) > finMes) continue;

      const pagoMes = arr.pagosMensuales.find((p) => p.mes === mes);
      const pagado = !!pagoMes;
      const montoMes = pagoMes?.monto ?? arr.monto;
      const esBaja = arr.estado === "baja";

      // Baja sin pago en el mes de salida o posterior → no se espera (se fue).
      // Se compara por MES, no por el timestamp exacto: comparar la fecha de
      // salida contra el fin de mes hacía que irse el ÚLTIMO día del mes dejara
      // la deuda de ese mes como esperada, mientras que irse cualquier otro día
      // la borraba. El día en que se hace clic en "dar de baja" no debe cambiar
      // la contabilidad. updatedAt es solo respaldo para bajas antiguas sin fechaBaja.
      const salida = new Date(arr.fechaBaja ?? arr.updatedAt);
      const salidaAnio = salida.getFullYear();
      const salidaMes = salida.getMonth() + 1;
      const mesEsDeSalidaOPosterior =
        anio > salidaAnio || (anio === salidaAnio && mes >= salidaMes);
      if (esBaja && !pagado && mesEsDeSalidaOPosterior) continue;

      // Mes ya confirmado: lo esperado es lo que se acordó ESE mes (la foto que
      // guarda PagoMensual), no el monto actual del arrendatario. RN-008: al
      // cambiar el monto (p. ej. por cambio de habitación) el historial previo
      // conserva su monto. Sin esto, un mes pagado completo a 100.000 mostraría
      // 50.000 de deuda fantasma al subir el monto a 150.000.
      // Incluye el caso de baja: el mes de cierre vale lo realmente recibido.
      const esperadoArr = pagado ? montoMes : arr.monto;

      esperadoMes += esperadoArr;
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
        monto: esperadoArr,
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

export async function calcularRecaudacion(anio: number): Promise<RecaudacionData> {
  const arrendatarios = await prisma.arrendatario.findMany({
    include: {
      pagosMensuales: { where: { anio } },
    },
  });

  return computarRecaudacion(arrendatarios, anio, new Date());
}
