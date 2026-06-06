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

function aEntero(anio: number, mes: number, dia: number): number {
  return anio * 10000 + mes * 100 + dia;
}

/**
 * Lista de meses sin PagoMensual desde fechaEntrada hasta mesActual inclusive, en orden FIFO.
 * Usado para redistribución de abonos y cálculo de cupo dinámico.
 */
export function mesesImpagosLista(
  pagosMensuales: Array<{ mes: number; anio: number }>,
  fechaEntrada: Date,
  mesActual: number,
  anioActual: number
): Array<{ mes: number; anio: number }> {
  const entrada = ymdEnChile(fechaEntrada);
  const resultado: Array<{ mes: number; anio: number }> = [];
  let anio = entrada.anio;
  let mes  = entrada.mes;

  while (aEntero(anio, mes, 1) <= aEntero(anioActual, mesActual, 1)) {
    const pagado = pagosMensuales.some((p) => p.mes === mes && p.anio === anio);
    if (!pagado) resultado.push({ mes, anio });
    mes++;
    if (mes > 12) { mes = 1; anio++; }
  }
  return resultado;
}

/**
 * Cantidad de meses sin PagoMensual desde fechaEntrada hasta mesActual inclusive.
 * Determina el multiplicador del cupo de abonos: cupo = monto × max(1, resultado).
 */
export function contarMesesImpagos(
  pagosMensuales: Array<{ mes: number; anio: number }>,
  fechaEntrada: Date,
  mesActual: number,
  anioActual: number
): number {
  return mesesImpagosLista(pagosMensuales, fechaEntrada, mesActual, anioActual).length;
}

/**
 * Detecta si el arrendatario tiene meses anteriores sin pago confirmado.
 * Se revisa desde el mes de entrada hasta el mes anterior al actual.
 * Si falta algún PagoMensual → deuda vencida → semáforo rojo.
 */
export function tieneDeudaVencida(
  pagosMensuales: Array<{ mes: number; anio: number }>,
  fechaEntrada: Date,
  mesActual: number,
  anioActual: number
): boolean {
  const entrada = ymdEnChile(fechaEntrada);
  let anio = entrada.anio;
  let mes  = entrada.mes;

  // Recorrer todos los meses desde la entrada hasta el mes anterior al actual
  while (anio < anioActual || (anio === anioActual && mes < mesActual)) {
    const pagado = pagosMensuales.some((p) => p.mes === mes && p.anio === anio);
    if (!pagado) return true; // encontró mes sin pagar → deuda vencida
    mes++;
    if (mes > 12) { mes = 1; anio++; }
  }
  return false;
}

/**
 * Determina el estado semáforo de pago para un arrendatario en un mes dado.
 * DA-010: 🟢 pagado | 🟢 al_dia | 🟡 pendiente | 🔴 vencido
 *
 * @param fechaPagoVig   - Día del mes de la fecha de pago vigente
 * @param hoy            - Fecha actual para comparación
 * @param mes            - Mes evaluado
 * @param anio           - Año evaluado
 * @param pagoConfirmado - true si existe PagoMensual confirmado para ese mes
 * @param deudaVencida   - true si hay meses anteriores sin pagar
 */
export function calcularEstadoPago(
  fechaPagoVig: number,
  hoy: Date,
  mes: number,
  anio: number,
  pagoConfirmado: boolean,
  deudaVencida: boolean = false
): EstadoPago {
  if (pagoConfirmado) return "pagado";  // pagó el mes actual → verde siempre
  if (deudaVencida) return "vencido";  // no pagó este mes + deuda anterior → rojo

  const h = ymdEnChile(hoy);
  const hoyMs  = Date.UTC(h.anio, h.mes - 1, h.dia);
  const pagoMs = Date.UTC(anio, mes - 1, fechaPagoVig);
  const diasRestantes = Math.round((pagoMs - hoyMs) / (1000 * 60 * 60 * 24));

  if (diasRestantes <= 0) return "vencido";   // venció o vence hoy         🔴
  if (diasRestantes <= 2) return "pendiente"; // vence mañana o pasado mañana 🟡
  return "al_dia";                            // faltan >2 días             🟢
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
 * Retorna el último mes (más reciente) anterior al actual sin PagoMensual confirmado.
 * Retorna null si todos los meses desde la entrada están pagados.
 * Usado para calcular "días vencidos" desde el pago histórico más reciente atrasado.
 */
export function ultimoMesConDeuda(
  pagosMensuales: Array<{ mes: number; anio: number }>,
  fechaEntrada: Date,
  mesActual: number,
  anioActual: number
): { mes: number; anio: number } | null {
  const entrada = ymdEnChile(fechaEntrada);
  let anio = entrada.anio;
  let mes  = entrada.mes;
  let ultimoImpago: { mes: number; anio: number } | null = null;

  while (anio < anioActual || (anio === anioActual && mes < mesActual)) {
    const pagado = pagosMensuales.some((p) => p.mes === mes && p.anio === anio);
    if (!pagado) ultimoImpago = { mes, anio };
    mes++;
    if (mes > 12) { mes = 1; anio++; }
  }

  return ultimoImpago;
}

/**
 * Calcula los días hasta el próximo pago considerando si el mes actual ya
 * está pagado y si hay deuda histórica de meses anteriores:
 *   - mesActualPagado = true  → días hasta el día de pago del mes siguiente
 *   - mesActualPagado = false + ultimoMesImpago → días desde el vencimiento
 *     del último mes impago (negativo = días vencidos acumulados)
 *   - mesActualPagado = false + sin deuda → días hasta el día de pago del mes actual
 */
export function calcularDiasParaProximoPago(
  fechaPagoVig: number,
  hoy: Date,
  mesActualPagado: boolean,
  ultimoMesImpago?: { mes: number; anio: number } | null
): number {
  const h = ymdEnChile(hoy);
  const hoyUtc = Date.UTC(h.anio, h.mes - 1, h.dia);

  // Hay deuda de meses anteriores y el mes actual no está pagado:
  // mostrar días desde el vencimiento del último mes impago (valor negativo)
  if (!mesActualPagado && ultimoMesImpago) {
    // Usar la fecha de vencimiento más reciente que ya pasó:
    // si el día de pago ya venció este mes (ej: día 5 y hoy es 6), usar ese;
    // si no (ej: día 25 y hoy es 6), usar el del mes impago más reciente.
    const pagoCurUtc = Date.UTC(h.anio, h.mes - 1, fechaPagoVig);
    const pagoOldUtc = Date.UTC(ultimoMesImpago.anio, ultimoMesImpago.mes - 1, fechaPagoVig);
    const pagoUtc = pagoCurUtc <= hoyUtc ? pagoCurUtc : pagoOldUtc;
    return Math.round((pagoUtc - hoyUtc) / (1000 * 60 * 60 * 24));
  }

  let anioObj = h.anio;
  let mesObj = h.mes;

  if (mesActualPagado) {
    mesObj++;
    if (mesObj > 12) {
      mesObj = 1;
      anioObj++;
    }
  }

  const pagoUtc = Date.UTC(anioObj, mesObj - 1, fechaPagoVig);
  return Math.round((pagoUtc - hoyUtc) / (1000 * 60 * 60 * 24));
}
