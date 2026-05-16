// Lógica de prórrogas — RN-005, RN-009
// Fuente de verdad: docs/BRD.md §5

import type { TipoProrroga } from "@/types";

/**
 * Determina la fecha de pago vigente considerando prórroga activa.
 * RN-009: la alerta se envía 1 día antes de la fecha vigente
 *         (prórroga si aplica, original si no)
 *
 * @param fechaPagoOrig - Día del mes de la fecha de entrada original (INMUTABLE — RN-002)
 * @param prorroga - Prórroga activa del arrendatario si existe
 * @param mesActual - Mes actual para verificar si la prórroga temporal sigue vigente
 * @param anioActual - Año actual
 */
export function obtenerFechaPagoVigente(
  fechaPagoOrig: number,
  prorroga: { tipo: TipoProrroga; nuevaFechaPago: number; mes?: number; anio?: number } | null,
  mesActual: number,
  anioActual: number
): number {
  if (!prorroga) return fechaPagoOrig;

  if (prorroga.tipo === "permanente") {
    // PR-ALT-003: nueva fecha estable siempre
    return prorroga.nuevaFechaPago;
  }

  if (prorroga.tipo === "temporal") {
    // PR-ALT-002: solo aplica para el mes/año específico
    if (prorroga.mes === mesActual && prorroga.anio === anioActual) {
      return prorroga.nuevaFechaPago;
    }
    // Fuera del mes de prórroga, vuelve a la fecha original
    return fechaPagoOrig;
  }

  return fechaPagoOrig;
}

/**
 * Verifica si un pago corresponde a un mes futuro.
 * RN-011: No se pueden registrar pagos de meses futuros.
 */
export function esMesFuturo(mes: number, anio: number, hoy: Date): boolean {
  const mesActual = hoy.getMonth() + 1;
  const anioActual = hoy.getFullYear();
  if (anio > anioActual) return true;
  if (anio === anioActual && mes > mesActual) return true;
  return false;
}
