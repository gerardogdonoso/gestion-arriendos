// Validaciones de pagos — RN-011, RN-012, RN-013, RN-017
// Fuente de verdad: docs/BRD.md §5, docs/SPEC.md §5.7

const MAX_MESES_ANTICIPO = 12;

/**
 * RN-011 (extendida): acepta meses pasados, el actual o hasta 12 meses futuros.
 * RN-012: permite pagos retroactivos.
 */
export function validarMesPago(
  mes: number,
  anio: number,
  hoy: Date = new Date()
): { valido: boolean; error?: string } {
  const mesActual = hoy.getMonth() + 1;
  const anioActual = hoy.getFullYear();

  // Calcular límite superior (mesActual + 12 meses)
  const limiteMesTotal = mesActual + MAX_MESES_ANTICIPO;
  const limiteAnio = anioActual + Math.floor((limiteMesTotal - 1) / 12);
  const limiteMes = ((limiteMesTotal - 1) % 12) + 1;

  // (anio, mes) > (limiteAnio, limiteMes) ?
  if (anio > limiteAnio || (anio === limiteAnio && mes > limiteMes)) {
    return {
      valido: false,
      error: `Fecha fuera de rango: máximo ${MAX_MESES_ANTICIPO} meses adelante (RN-011)`,
    };
  }

  return { valido: true };
}

/**
 * RN-017: Bloquea sobrepago. El total abonado en (mes,anio) no puede
 * superar el monto esperado del arrendatario para ese mes.
 *
 * - `totalAbonadoActual`: suma de abonos YA registrados ese mes
 *   (sin contar el nuevo). Para edición, restar el monto previo del
 *   abono editado antes de pasar este valor.
 */
export function validarSobrepago(
  montoAbonoNuevo: number,
  montoEsperado: number,
  totalAbonadoActual: number
): { valido: boolean; error?: string } {
  if (totalAbonadoActual + montoAbonoNuevo > montoEsperado) {
    const exceso = totalAbonadoActual + montoAbonoNuevo - montoEsperado;
    return {
      valido: false,
      error: `El abono supera lo esperado para ese mes en $${exceso.toLocaleString("es-CL")} (RN-017). Reduzca el monto o elija otro mes (anticipo).`,
    };
  }
  return { valido: true };
}

/**
 * RN-001: Verifica que la habitación no esté ocupada antes de asignarla.
 * CB-007: El sistema bloquea la asignación si la habitación está ocupada.
 */
export function validarHabitacionDisponible(
  piso: number,
  habitacion: number,
  ocupadas: { piso: number; habitacion: number }[]
): { valido: boolean; error?: string } {
  const ocupada = ocupadas.some((o) => o.piso === piso && o.habitacion === habitacion);
  if (ocupada) {
    return {
      valido: false,
      error: `La habitación ${habitacion} (Piso ${piso}) está ocupada. Debe dar de baja al ocupante actual antes de asignarla (RN-001, CB-007)`,
    };
  }
  return { valido: true };
}
