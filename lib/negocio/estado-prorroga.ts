// Estado de una prórroga: VIGENTE o, si ya no rige, por qué pasó al historial.
// BRD: RN-023, RN-022, CB-013, CB-016, CB-017, CB-018 | SPEC §2.6, §5.7c | D-12
//
// Regla del dueño (2026-12-05): «si se paga el mes, la prórroga queda sin efecto, pero queda el
// historial. Y si él no cumple, yo tengo que ingresar una nueva prórroga con la fecha de pago».
// Y si llega la fecha sin pago y no se registra otra, la prórroga pasa sola al historial.
//
// - Una prórroga TEMPORAL pertenece al mes de su fecha (CB-016): «el mes pagado» es ese mes.
// - Una prórroga REEMPLAZADA es la que pisa otra posterior: una permanente, o una temporal del
//   mismo mes (CB-013). Es la misma regla del aviso de compromiso (avisos.ts usa esta función).
// - Una prórroga ANULADA no cuenta para nada: no avisa, no reemplaza a otra y no es vigente;
//   solo queda en el historial.
// - Una PERMANENTE es vigente mientras su multa siga sin pagar (igual que el punto de la grilla).
// Todas las fechas se comparan como día calendario de Chile (Vercel corre en UTC).

import { ymdEnChile } from "@/lib/negocio/semaforo";

/** Lo mínimo que necesita el cálculo (permite testear sin base de datos). */
export type ProrrogaParaEstado = {
  id: number;
  tipo: string; // "temporal" | "permanente"
  nuevaFechaPago: Date;
  createdAt: Date;
  anuladaEn?: Date | null;
  penalizacionPagada?: boolean;
};

export type PagoParaEstado = { mes: number; anio: number; confirmadoEn?: Date | null };

export type EstadoProrroga =
  | { estado: "vigente" }
  /** El administrador la anuló: queda solo en el historial. */
  | { estado: "anulada"; el: Date }
  /** Otra prórroga la reemplazó ANTES de que llegara su fecha (cambió la fecha). */
  | { estado: "reemplazada"; por: ProrrogaParaEstado }
  /** Llegó su fecha sin el mes pagado. `por` es la prórroga que se registró después, si hay. */
  | { estado: "no_pago"; por: ProrrogaParaEstado | null }
  /** El mes de su fecha quedó pagado; `registradoEl` es cuándo se confirmó ese mes. */
  | { estado: "pagada"; registradoEl: Date | null }
  /** Permanente con la multa pagada: el día de pago ya cambió y no queda nada pendiente. */
  | { estado: "multa_pagada" }
  /** La persona se fue (baja) con la prórroga todavía sin resolver. */
  | { estado: "baja" };

const diaMs = (d: Date): number => {
  const f = ymdEnChile(d);
  return Date.UTC(f.anio, f.mes - 1, f.dia);
};

/** Una prórroga posterior pisa a la anterior; con la misma hora de registro gana el id mayor. */
export function esPosterior(a: ProrrogaParaEstado, b: ProrrogaParaEstado): boolean {
  const ta = a.createdAt.getTime();
  const tb = b.createdAt.getTime();
  return ta > tb || (ta === tb && a.id > b.id);
}

/**
 * La primera prórroga NO anulada, registrada después de `p`, que la reemplaza: una permanente,
 * o (si `p` es temporal) una temporal con fecha en el mismo mes que la de `p`. `null` si ninguna.
 */
export function prorrogaQueLaReemplaza<T extends ProrrogaParaEstado>(p: T, todas: ReadonlyArray<T>): T | null {
  const f = ymdEnChile(p.nuevaFechaPago);
  const candidatas = todas.filter((q) => {
    if (q.id === p.id || q.anuladaEn || !esPosterior(q, p)) return false;
    if (q.tipo === "permanente") return true;
    if (p.tipo !== "temporal" || q.tipo !== "temporal") return false;
    const fq = ymdEnChile(q.nuevaFechaPago);
    return fq.mes === f.mes && fq.anio === f.anio;
  });
  if (candidatas.length === 0) return null;
  return candidatas.reduce((primera, q) => (esPosterior(primera, q) ? q : primera));
}

/**
 * Estado de la prórroga `p` hoy.
 *
 * @param todas   TODAS las prórrogas de la misma persona (incluida `p`): hacen falta para saber
 *                si otra posterior la reemplazó.
 * @param pagos   Meses pagados (`PagoMensual`) de esa persona.
 * @param hoy     Se interpreta en hora de Chile.
 * @param activo  `false` si la persona está dada de baja: lo que seguía sin resolver pasa al
 *                historial como «baja».
 */
export function estadoProrroga(
  p: ProrrogaParaEstado,
  todas: ReadonlyArray<ProrrogaParaEstado>,
  pagos: ReadonlyArray<PagoParaEstado>,
  hoy: Date,
  activo: boolean = true
): EstadoProrroga {
  const estado = estadoSinBaja(p, todas, pagos, hoy);
  return estado.estado === "vigente" && !activo ? { estado: "baja" } : estado;
}

function estadoSinBaja(
  p: ProrrogaParaEstado,
  todas: ReadonlyArray<ProrrogaParaEstado>,
  pagos: ReadonlyArray<PagoParaEstado>,
  hoy: Date
): EstadoProrroga {
  if (p.anuladaEn) return { estado: "anulada", el: p.anuladaEn };

  const sucesora = prorrogaQueLaReemplaza(p, todas);

  if (p.tipo === "permanente") {
    if (sucesora) return { estado: "reemplazada", por: sucesora };
    return p.penalizacionPagada ? { estado: "multa_pagada" } : { estado: "vigente" };
  }

  const fechaMs = diaMs(p.nuevaFechaPago);
  if (sucesora) {
    // Registrada hasta el mismo día de la fecha: cambió la fecha. Después: no pagó ese día.
    return diaMs(sucesora.createdAt) <= fechaMs
      ? { estado: "reemplazada", por: sucesora }
      : { estado: "no_pago", por: sucesora };
  }

  const f = ymdEnChile(p.nuevaFechaPago);
  const pago = pagos.find((pm) => pm.mes === f.mes && pm.anio === f.anio);
  if (pago) return { estado: "pagada", registradoEl: pago.confirmadoEn ?? null };

  if (fechaMs < diaMs(hoy)) return { estado: "no_pago", por: null };
  return { estado: "vigente" };
}

/**
 * La prórroga vigente que muestra la grilla (el círculo violeta con el día), o `null`. Si hubiera una
 * temporal y una permanente vigentes a la vez, se muestra la temporal: es el compromiso más próximo.
 */
export function prorrogaVigente<T extends ProrrogaParaEstado>(
  todas: ReadonlyArray<T>,
  pagos: ReadonlyArray<PagoParaEstado>,
  hoy: Date
): T | null {
  const vigentes = todas.filter((p) => estadoProrroga(p, todas, pagos, hoy).estado === "vigente");
  return vigentes.find((p) => p.tipo === "temporal") ?? vigentes[0] ?? null;
}
