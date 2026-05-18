// Lógica de semáforo de pagos — DA-010
// Fuente de verdad: docs/BRD.md §6

import type { EstadoPago } from "@/types";

/**
 * Determina el estado semáforo de pago para un arrendatario en un mes dado.
 * DA-010: 🟢 pagado | 🟡 parcial | 🔴 impago | vencido
 *
 * @param montoEsperado - Monto mensual acordado (DA-006)
 * @param montoAbonado - Suma de abonos registrados para el mes (DA-009)
 * @param fechaPagoVig - Día del mes de la fecha de pago vigente
 * @param hoy - Fecha actual para comparación
 * @param mes - Mes evaluado
 * @param anio - Año evaluado
 */
export function calcularEstadoPago(
  montoEsperado: number,
  montoAbonado: number,
  fechaPagoVig: number,
  hoy: Date,
  mes: number,
  anio: number
): EstadoPago {
  const mesActual = hoy.getMonth() + 1;
  const anioActual = hoy.getFullYear();
  const diaActual = hoy.getDate();

  // Pago completo
  if (montoAbonado >= montoEsperado) return "pagado";

  // Sin ningún pago
  if (montoAbonado === 0) {
    // Verificar si la fecha de pago ya venció
    const fechaVencimiento = new Date(anio, mes - 1, fechaPagoVig);
    if (hoy > fechaVencimiento) return "vencido";
    // Antes del vencimiento sin pago → no hay deuda exigible aún → verde
    return "pagado";
  }

  // Abono parcial
  return "parcial";
}

/**
 * Calcula los días restantes hasta la fecha de pago vigente del mes actual.
 * Retorna número negativo si ya venció (días de atraso).
 */
export function calcularDiasRestantes(
  fechaPagoVig: number,
  hoy: Date
): number {
  const mesActual = hoy.getMonth() + 1;
  const anioActual = hoy.getFullYear();
  const fechaPago = new Date(anioActual, mesActual - 1, fechaPagoVig);
  const diffMs = fechaPago.getTime() - hoy.getTime();
  return Math.ceil(diffMs / (1000 * 60 * 60 * 24));
}

/**
 * Calcula los días hasta el próximo pago considerando si el mes actual ya
 * está pagado:
 *   - Si mesActualPagado = true → días hasta el día de pago del mes siguiente
 *   - Si mesActualPagado = false → días hasta el día de pago del mes actual
 *     (negativo si ya venció = días de atraso sin pagar)
 */
export function calcularDiasParaProximoPago(
  fechaPagoVig: number,
  hoy: Date,
  mesActualPagado: boolean
): number {
  let anioObj = hoy.getFullYear();
  let mesObj = hoy.getMonth() + 1;

  if (mesActualPagado) {
    mesObj++;
    if (mesObj > 12) {
      mesObj = 1;
      anioObj++;
    }
  }

  const fechaProxima = new Date(anioObj, mesObj - 1, fechaPagoVig);
  const diffMs = fechaProxima.getTime() - hoy.getTime();
  return Math.ceil(diffMs / (1000 * 60 * 60 * 24));
}
