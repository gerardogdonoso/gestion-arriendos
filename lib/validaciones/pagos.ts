// Validaciones — RN-001

/**
 * RN-001: Verifica que la habitación no esté ocupada antes de asignarla.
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
