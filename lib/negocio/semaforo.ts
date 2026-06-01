// Lógica de semáforo de pagos — DA-010
// Fuente de verdad: docs/BRD.md §6
//
// Estados:
//   pagado   → PagoMensual confirmado por admin
//   pendiente → antes del vencimiento, sin confirmar
//   vencido   → pasó el día de pago, sin confirmar

import type { EstadoPago } from "@/types";

const TZ = "America/Santiago";

// Fecha (Y/M/D) interpretada en zona horaria de Chile. Necesario porque
// Vercel corre en UTC: sin esto, "vencido" se dispara horas antes de
// medianoche local en Chile (UTC-4/-3).
export function ymdEnChile(d: Date): { anio: number; mes: number; dia: number } {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(d);
  const get = (t: string) => Number(parts.find((p) => p.type === t)!.value);
  return { anio: get("year"), mes: get("month"), dia: get("day") };
}

// Día del mes (1-31) de una fecha, interpretado en zona horaria de Chile.
// Usar en lugar de Date.getDate() para fechas almacenadas en UTC (Prisma),
// que en Vercel devolverían el día UTC, no el día local de Chile.
export function diaEnChile(d: Date): number {
  return ymdEnChile(d).dia;
}

function aEntero(anio: number, mes: number, dia: number): number {
  return anio * 10000 + mes * 100 + dia;
}

/**
 * Determina el estado semáforo de pago para un arrendatario en un mes dado.
 * DA-010: 🟢 pagado | 🟡 pendiente | 🔴 vencido
 *
 * @param fechaPagoVig  - Día del mes de la fecha de pago vigente
 * @param hoy          - Fecha actual para comparación
 * @param mes          - Mes evaluado
 * @param anio         - Año evaluado
 * @param pagoConfirmado - true si existe PagoMensual confirmado para ese mes
 */
export function calcularEstadoPago(
  fechaPagoVig: number,
  hoy: Date,
  mes: number,
  anio: number,
  pagoConfirmado: boolean
): EstadoPago {
  if (pagoConfirmado) return "pagado";

  // Días restantes hasta la fecha de pago (Chile TZ, cruzando meses correctamente)
  const h = ymdEnChile(hoy);
  const hoyMs  = Date.UTC(h.anio, h.mes - 1, h.dia);
  const pagoMs = Date.UTC(anio, mes - 1, fechaPagoVig);
  const diasRestantes = Math.round((pagoMs - hoyMs) / (1000 * 60 * 60 * 24));

  if (diasRestantes < 0)  return "vencido";   // ya venció sin pagar
  if (diasRestantes <= 1) return "pendiente"; // vence hoy o mañana → alerta
  return "pagado";                            // > 1 día → verde, sin urgencia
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
