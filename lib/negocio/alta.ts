// Alta de arrendatario: qué registros de dinero deja el primer mes.
// BRD: RN-015, RN-018, CA-002, CA-008 | decisiones D-01 (backfill), D-09 (abono parcial) | SPEC §5.9
//
// Lógica pura (sin Prisma, sin reloj propio): `hoy` y `ahora` se inyectan para poder
// testearla. `app/api/arrendatarios/route.ts` valida con `validarPrimerPago` y ejecuta el
// plan dentro de su transacción.

import { ymdEnChile } from "@/lib/negocio/semaforo";
import type { PrimerPagoEstado } from "@/lib/validaciones/alta";

export type MesAnio = { mes: number; anio: number };

export type PlanAlta = {
  /** Plata recibida al entrar (completo: el arriendo; parcial: lo recibido). */
  abonoInicial: { monto: number; fechaAbono: Date; createdAt: Date };
  /** Confirmación del mes de entrada; null con abono parcial (el mes queda sin confirmar, D-09). */
  confirmarMesEntrada: { mes: number; anio: number; monto: number; confirmadoEn: Date } | null;
  /** D-01: meses entre la entrada y hoy que se dan por pagados al registrar a alguien antiguo. */
  backfill: Array<{ mes: number; anio: number; monto: number; confirmadoEn: Date }>;
};

/** Mes y año de la fecha de entrada, en fecha de Chile (la ruta la guarda a las 12:00 UTC). */
export function mesEntrada(fechaEntrada: Date): MesAnio {
  const e = ymdEnChile(fechaEntrada);
  return { mes: e.mes, anio: e.anio };
}

/**
 * D-01: meses posteriores al de entrada que se confirman automáticamente al registrar a
 * alguien que ya vivía en la hostal: desde el mes siguiente a la entrada hasta el mes
 * anterior a hoy, e incluyendo el mes en curso si su día de pago ya llegó.
 *
 * `hoy` se lee con getters UTC: en Vercel el servidor corre en UTC, así que es lo mismo
 * que hacía la ruta, y en el PC de desarrollo (hora de Chile) el resultado no cambia.
 */
export function mesesBackfill(fechaEntrada: Date, diaPago: number, hoy: Date): MesAnio[] {
  const entrada = mesEntrada(fechaEntrada);
  const anioActual = hoy.getUTCFullYear();
  const mesActual = hoy.getUTCMonth() + 1;
  const incluirMesActual = hoy.getUTCDate() >= diaPago;

  const meses: MesAnio[] = [];
  let anio = entrada.anio;
  let mes = entrada.mes + 1;
  if (mes > 12) { mes = 1; anio++; }

  while (
    anio < anioActual ||
    (anio === anioActual && mes < mesActual) ||
    (incluirMesActual && anio === anioActual && mes === mesActual)
  ) {
    meses.push({ mes, anio });
    mes++;
    if (mes > 12) { mes = 1; anio++; }
  }
  return meses;
}

/**
 * Registros que deja el alta (RN-015):
 * - completo: abono por el arriendo + mes de entrada confirmado + backfill D-01.
 * - parcial: SOLO el abono por lo recibido. El mes de entrada queda sin confirmar y se
 *   cierra como cualquier ciclo («+ Abono» y «Pagar con créditos», RN-018). D-09.
 * Los montos ya vienen validados por `validarPrimerPago` (parcial nunca llega con backfill).
 */
export function planAlta(args: {
  estado: PrimerPagoEstado;
  primerPagoMonto: number;
  monto: number;
  fechaEntrada: Date;
  diaPago: number;
  hoy: Date;
  ahora: Date;
}): PlanAlta {
  const { estado, primerPagoMonto, monto, fechaEntrada, diaPago, hoy, ahora } = args;
  const entrada = mesEntrada(fechaEntrada);

  return {
    abonoInicial: { monto: primerPagoMonto, fechaAbono: fechaEntrada, createdAt: ahora },
    // Mismo instante que el abono: el corte de abonosDelCiclo es estricto, así el abono
    // inicial queda fuera del ciclo siguiente (B-006, DT-006). Jamás fechar con la entrada.
    confirmarMesEntrada:
      estado === "completo"
        ? { mes: entrada.mes, anio: entrada.anio, monto, confirmadoEn: ahora }
        : null,
    backfill: mesesBackfill(fechaEntrada, diaPago, hoy).map(({ mes, anio }) => ({
      mes,
      anio,
      monto,
      confirmadoEn: new Date(Date.UTC(anio, mes - 1, diaPago)),
    })),
  };
}
