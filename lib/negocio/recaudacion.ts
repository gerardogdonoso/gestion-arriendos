// Lógica de recaudación — DA-014, DA-015, DA-016
// Fuente de verdad: docs/BRD.md §6

import type { ResumenRecaudacion } from "@/types";

/**
 * Calcula el resumen de recaudación para el mes y año actuales.
 * DA-014: total recaudado en el año
 * DA-015: total recaudado en el mes actual
 * DA-016: total pendiente en el mes actual
 *
 * @param pagosAnio - Array de pagos del año en curso
 * @param pagosMes - Array de pagos del mes actual
 * @param montosTotalesMes - Suma de montos esperados de todos los arrendatarios activos
 * @param mes - Mes actual
 * @param anio - Año actual
 */
export function calcularRecaudacion(
  totalRecaudadoAnio: number,
  totalRecaudadoMes: number,
  totalEsperadoMes: number,
  mes: number,
  anio: number
): ResumenRecaudacion {
  return {
    totalAnio: totalRecaudadoAnio,           // DA-014
    totalMesActual: totalRecaudadoMes,       // DA-015
    pendienteMesActual: Math.max(0, totalEsperadoMes - totalRecaudadoMes), // DA-016
    mes,
    anio,
  };
}
