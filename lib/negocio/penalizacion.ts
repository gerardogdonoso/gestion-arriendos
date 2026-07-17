// Lógica de penalización — RN-004, RN-005
// Fuente de verdad: docs/BRD.md §5

const MS_DIA = 86_400_000;

/** Último día del mes (1-31) para un (year, month). month es 0-based. */
function ultimoDiaDelMes(year: number, month: number): number {
  return new Date(year, month + 1, 0).getDate();
}

/** Suma 1 mes ajustando el día al último del mes si no existe (ej: 31 → 28/29/30). */
export function sumarUnMesAjustado(fecha: Date): Date {
  const y = fecha.getFullYear();
  const m = fecha.getMonth();
  const d = fecha.getDate();
  const nuevoMes = m + 1;
  const diaMax = ultimoDiaDelMes(y, nuevoMes);
  return new Date(y, nuevoMes, Math.min(d, diaMax), 12, 0, 0, 0);
}

/** Primer vencimiento: primer (year, month, fechaPagoOrig) que sea >= fechaEntrada. */
export function primerVencimientoDesde(fechaEntrada: Date, diaPago: number): Date {
  const y = fechaEntrada.getFullYear();
  const m = fechaEntrada.getMonth();
  const candidata = new Date(y, m, diaPago, 12, 0, 0, 0);
  if (candidata.getTime() >= fechaEntrada.getTime()) return candidata;
  return new Date(y, m + 1, diaPago, 12, 0, 0, 0);
}

/**
 * Ancla del calendario actual:
 * - nuevaFechaPago de la última prórroga permanente con penalizacionPagada=true, o
 * - primer vencimiento derivado de fechaEntrada + fechaPagoOrig.
 * Las prórrogas temporales NO afectan el ancla.
 */
export function obtenerFechaAncla(
  fechaEntrada: Date,
  fechaPagoOrig: number,
  prorrogas: Array<{
    tipo: string;
    penalizacionPagada: boolean;
    nuevaFechaPago: Date;
    createdAt: Date;
  }>
): Date {
  const ultimaPagada = prorrogas
    .filter((p) => p.tipo === "permanente" && p.penalizacionPagada)
    .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())[0];
  if (ultimaPagada) return ultimaPagada.nuevaFechaPago;
  return primerVencimientoDesde(fechaEntrada, fechaPagoOrig);
}

/** Avanza el ancla mes a mes hasta superar estrictamente "hoy". */
export function proximaFechaDePagoDesdeAncla(ancla: Date, hoy: Date): Date {
  let cursor = new Date(ancla);
  while (cursor.getTime() <= hoy.getTime()) {
    cursor = sumarUnMesAjustado(cursor);
  }
  return cursor;
}

/**
 * Proyecta el día del ancla al mes/año de una fecha objetivo, ajustando el día
 * al último del mes si no existe (ej: ancla día 31 → 28/29/30 según el mes).
 * Ej: ancla día 3 + objetivo en agosto → 3-ago.
 */
export function anclaEnMesDe(ancla: Date, objetivo: Date): Date {
  const y = objetivo.getFullYear();
  const m = objetivo.getMonth();
  const diaMax = ultimoDiaDelMes(y, m);
  return new Date(y, m, Math.min(ancla.getDate(), diaMax), 12, 0, 0, 0);
}

/**
 * Días corridos que se defiere la fecha de pago en una prórroga PERMANENTE:
 * diferencia entre la nueva fecha y el vencimiento del CICLO ACTUAL
 * (el día-ancla proyectado al mes de HOY). Cuenta los días reales que la fecha
 * se corre desde el vencimiento vigente (RN-004; CA-003: día 5 → día 15 = 10 días).
 *
 * - Cuanto más lejos la nueva fecha, MÁS días (hoy 17-jul, ancla día 3:
 *   17-jul → 14 días; 17-ago → 45 días).
 * - Independiente de si el mes está pagado o impago (la deuda mensual es un
 *   registro aparte, RN-006).
 * - Si la nueva fecha es ≤ al vencimiento vigente (se adelanta), 0 (sin multa).
 */
export function calcularDiasPenalizacion(
  ancla: Date,
  nuevaFechaPago: Date,
  hoy: Date
): number {
  const referencia = anclaEnMesDe(ancla, hoy);
  const dias = Math.floor((nuevaFechaPago.getTime() - referencia.getTime()) / MS_DIA);
  return Math.max(0, dias);
}

/** RN-004: monto mensual ÷ 30 × días de atraso. */
export function calcularPenalizacion(
  montoMensual: number,
  diasAtraso: number
): number {
  return (montoMensual / 30) * diasAtraso;
}
