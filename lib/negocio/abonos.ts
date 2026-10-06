// Lógica de ciclo de abonos.
// Un abono = plata recibida (fecha + monto, sin mes destino). Los abonos se
// acumulan hasta el monto del arriendo; al confirmar/pagar el mes se "consume"
// el ciclo y el conteo vuelve a cero.

/**
 * Abonos pertenecientes al ciclo actual: los registrados DESPUÉS de la última
 * confirmación de mes. Confirmar un mes reinicia el ciclo (los abonos previos
 * quedan antes del corte y no cuentan para el cap del ciclo siguiente).
 *
 * Si no hay ningún PagoMensual confirmado, todos los abonos son del ciclo.
 *
 * El corte es ESTRICTO (createdAt > max(confirmadoEn)): un abono registrado en el mismo
 * instante que la confirmación queda FUERA. El alta depende de esto: el abono inicial y el
 * PagoMensual del mes de entrada se guardan con un mismo `ahora` (B-006, DT-006). Jamás
 * fechar `confirmadoEn` hacia atrás: el abono volvería a contar en el ciclo siguiente.
 */
export function abonosDelCiclo<T extends { createdAt: Date }>(
  abonos: T[],
  pagosMensuales: { confirmadoEn: Date }[]
): T[] {
  const ultima = pagosMensuales.reduce<Date | null>(
    (max, p) => (!max || p.confirmadoEn > max ? p.confirmadoEn : max),
    null
  );
  return ultima ? abonos.filter((a) => a.createdAt > ultima) : abonos;
}
