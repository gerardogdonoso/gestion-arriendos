// Lógica de penalización — RN-004 y RN-005
// Fuente de verdad: docs/BRD.md §5

/**
 * RN-004: Calcula la penalización por prórroga permanente.
 * Fórmula: monto mensual ÷ 30 × días corridos desde fecha de entrada original
 *
 * @param montoMensual - Monto de arriendo mensual acordado (DA-006)
 * @param diasCorridos - Días de diferencia entre fecha original y nueva fecha de pago
 * @returns Monto de penalización a cobrar (DA-013)
 */
export function calcularPenalizacion(
  montoMensual: number,
  diasCorridos: number
): number {
  // RN-005: solo aplica en prórroga permanente (validar antes de llamar)
  return (montoMensual / 30) * diasCorridos;
}

/**
 * Calcula los días corridos entre la fecha de pago original y la nueva fecha.
 * Siempre se mide desde el día de entrada original (RN-002).
 *
 * @param diaOriginal - Día del mes de la fecha de entrada original (fechaPagoOrig)
 * @param diaNuevo - Nuevo día del mes acordado para la prórroga permanente
 * @returns Días de diferencia (positivo si el nuevo día es posterior)
 */
export function calcularDiasCorridos(
  diaOriginal: number,
  diaNuevo: number
): number {
  return diaNuevo - diaOriginal;
}
