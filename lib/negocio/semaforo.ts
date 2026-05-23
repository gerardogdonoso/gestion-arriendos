// Lógica de semáforo de pagos — DA-010
// Fuente de verdad: docs/BRD.md §6

import type { EstadoPago } from "@/types";

const TZ = "America/Santiago";

// Fecha (Y/M/D) interpretada en zona horaria de Chile. Necesario porque
// Vercel corre en UTC: sin esto, "vencido" se dispara horas antes de
// medianoche local en Chile (UTC-4/-3).
function ymdEnChile(d: Date): { anio: number; mes: number; dia: number } {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(d);
  const get = (t: string) => Number(parts.find((p) => p.type === t)!.value);
  return { anio: get("year"), mes: get("month"), dia: get("day") };
}

function aEntero(anio: number, mes: number, dia: number): number {
  return anio * 10000 + mes * 100 + dia;
}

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
  // Pago completo
  if (montoAbonado >= montoEsperado) return "pagado";

  // Sin ningún pago
  if (montoAbonado === 0) {
    // Comparar fecha-solo en TZ Chile: vencido a partir de 00:00 del día de pago.
    const h = ymdEnChile(hoy);
    if (aEntero(h.anio, h.mes, h.dia) >= aEntero(anio, mes, fechaPagoVig)) {
      return "vencido";
    }
    // Antes del vencimiento sin pago → no hay deuda exigible aún → verde
    return "pagado";
  }

  // Abono parcial
  return "parcial";
}

/**
 * Calcula los días restantes hasta la fecha de pago vigente del mes actual.
 * Retorna número negativo si ya venció (días de atraso). Calculado en TZ Chile.
 */
export function calcularDiasRestantes(
  fechaPagoVig: number,
  hoy: Date
): number {
  const h = ymdEnChile(hoy);
  // UTC para diferencia estable en días sin DST drift
  const hoyUtc  = Date.UTC(h.anio, h.mes - 1, h.dia);
  const pagoUtc = Date.UTC(h.anio, h.mes - 1, fechaPagoVig);
  return Math.round((pagoUtc - hoyUtc) / (1000 * 60 * 60 * 24));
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
  const h = ymdEnChile(hoy);
  let anioObj = h.anio;
  let mesObj = h.mes;

  if (mesActualPagado) {
    mesObj++;
    if (mesObj > 12) {
      mesObj = 1;
      anioObj++;
    }
  }

  const hoyUtc  = Date.UTC(h.anio, h.mes - 1, h.dia);
  const pagoUtc = Date.UTC(anioObj, mesObj - 1, fechaPagoVig);
  return Math.round((pagoUtc - hoyUtc) / (1000 * 60 * 60 * 24));
}
