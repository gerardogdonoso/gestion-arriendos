// Lógica de ciclo de abonos.
// Un abono = plata recibida (fecha + monto, sin mes destino). Los abonos se
// acumulan hasta el monto del arriendo; al confirmar/pagar el mes se descuenta su
// monto y lo que sobra sigue como crédito del mes siguiente (creditoDisponible, D-11).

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

/**
 * Crédito disponible: la plata recibida (abonos) que todavía no pagó ningún mes.
 *
 * Recorre en orden los abonos (por `createdAt`) y los pagos de mes (por `confirmadoEn`; los
 * meses pagados en un mismo clic comparten instante y se descuentan juntos). Un pago de mes
 * hecho con crédito descuenta su monto y LO QUE SOBRA SIGUE como crédito del mes siguiente
 * (D-11, B-008). Antes se perdía: `abonosDelCiclo` corta en cada pago y deja fuera el sobrante.
 * Un pago de mes hecho sin crédito («Confirmar pago» directo) no descuenta nada.
 *
 * Empate de instante: el abono va ANTES que el pago y queda pagado por él. El alta depende de
 * esto: abono inicial y mes de entrada con un mismo `ahora` (B-006, DT-006).
 *
 * Sin sobrantes da lo mismo que sumar `abonosDelCiclo`.
 */
export function creditoDisponible(
  abonos: { monto: number; createdAt: Date }[],
  pagosMensuales: { monto: number; confirmadoEn: Date }[]
): number {
  const pagosPorInstante = new Map<number, number>();
  for (const p of pagosMensuales) {
    const t = p.confirmadoEn.getTime();
    pagosPorInstante.set(t, (pagosPorInstante.get(t) ?? 0) + p.monto);
  }
  const eventos = [
    ...abonos.map((a) => ({ t: a.createdAt.getTime(), esPago: false, monto: a.monto })),
    ...[...pagosPorInstante].map(([t, monto]) => ({ t, esPago: true, monto })),
  ].sort((x, y) => x.t - y.t || Number(x.esPago) - Number(y.esPago));

  let credito = 0;
  for (const e of eventos) {
    if (!e.esPago) credito += e.monto;
    else if (credito > 0) credito = Math.max(0, credito - e.monto);
  }
  return credito;
}
