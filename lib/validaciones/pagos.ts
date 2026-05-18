// Validaciones de pagos — RN-011, RN-012, RN-013
// Fuente de verdad: docs/BRD.md §5

/**
 * RN-011: Bloquea el registro de pagos para meses futuros.
 * RN-012: Permite pagos retroactivos.
 */
export function validarMesPago(
  mes: number,
  anio: number,
  hoy: Date = new Date()
): { valido: boolean; error?: string } {
  const mesActual = hoy.getMonth() + 1;
  const anioActual = hoy.getFullYear();

  if (anio > anioActual || (anio === anioActual && mes > mesActual)) {
    return {
      valido: false,
      error: "No se pueden registrar pagos para meses futuros (RN-011)",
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
