// Lógica de prórrogas — RN-005, RN-009
// Fuente de verdad: docs/BRD.md §5

import type { TipoProrroga } from "@/types";
import { ymdEnChile, diaEnChile } from "@/lib/negocio/semaforo";

/**
 * Determina el DÍA del mes vigente para el pago, considerando prórroga activa.
 * RN-009: la alerta se envía 1 día antes de la fecha vigente.
 *
 * - Permanente: día de `nuevaFechaPago` (fecha completa).
 * - Temporal: día de `nuevaFechaPago` si el mes/año coincide con el actual; si
 *   no, vuelve a `fechaPagoOrig`.
 */
export function obtenerFechaPagoVigente(
  fechaPagoOrig: number,
  prorroga: {
    tipo: TipoProrroga;
    nuevaFechaPago: Date;
    mes?: number;
    anio?: number;
  } | null,
  mesActual: number,
  anioActual: number
): number {
  if (!prorroga) return fechaPagoOrig;

  if (prorroga.tipo === "permanente") {
    return diaEnChile(prorroga.nuevaFechaPago);
  }

  if (prorroga.tipo === "temporal") {
    if (prorroga.mes === mesActual && prorroga.anio === anioActual) {
      return diaEnChile(prorroga.nuevaFechaPago);
    }
    return fechaPagoOrig;
  }

  return fechaPagoOrig;
}

/**
 * RN-011: no se pueden registrar pagos de meses futuros.
 */
export function esMesFuturo(mes: number, anio: number, hoy: Date): boolean {
  const { mes: mesActual, anio: anioActual } = ymdEnChile(hoy);
  if (anio > anioActual) return true;
  if (anio === anioActual && mes > mesActual) return true;
  return false;
}
