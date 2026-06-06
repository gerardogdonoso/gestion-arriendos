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
 * Días de atraso: cuánto se corre HACIA ADELANTE la nueva fecha de pago
 * respecto a la próxima fecha esperada desde el ancla.
 * Si hay un vencimiento impago en el pasado (ultimoVencimientoImpago), se usa
 * ese como referencia en vez del próximo ciclo futuro.
 * Si la nueva fecha es igual o anterior a la referencia, devuelve 0 (sin multa).
 */
export function calcularDiasPenalizacion(
  ancla: Date,
  nuevaFechaPago: Date,
  hoy: Date,
  ultimoVencimientoImpago?: Date | null
): number {
  let referencia = proximaFechaDePagoDesdeAncla(ancla, hoy);

  // Si hay un vencimiento impago pasado y la nueva fecha lo supera,
  // usar ese como referencia en vez del próximo ciclo futuro.
  if (ultimoVencimientoImpago && ultimoVencimientoImpago < nuevaFechaPago) {
    referencia = ultimoVencimientoImpago;
  }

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
