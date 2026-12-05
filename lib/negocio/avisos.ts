// Avisos push — decide A QUIÉN avisar y qué decir. Dos avisos, independientes entre sí:
//  1. "Venció el plazo de pago" (AL-009): plazosVencidosRecientes + construirAviso.
//  2. "Compromiso de pago" (AL-010): compromisosDePagoRecientes + construirAvisoCompromiso.
// BRD: AL-009, AL-010, PR-009, PR-011, RN-019, RN-020, RN-021, RN-022, CE-006 | SPEC §5.7b
//
// "Vencido" significa lo mismo que el rojo de la grilla (DA-010): llegó el día de pago
// vigente (`fechaPagoVig`) sin PagoMensual de ese mes. Se usa la misma fecha y la misma
// cuenta que `calcularEstadoPago` (semaforo.ts); la prórroga temporal no mueve el rojo.
// El aviso de compromiso NO cambia eso: es un segundo aviso que usa la fecha de la
// prórroga temporal ("se comprometió a pagar el día 20") y deja el rojo donde estaba.

import { ymdEnChile } from "@/lib/negocio/semaforo";

/** Forma mínima que necesita el cálculo (permite testear sin DB). */
export type ArrendatarioParaAviso = {
  id: number;
  nombre: string;
  piso: number;
  habitacion: number;
  estado: string;
  fechaEntrada: Date;
  fechaPagoVig: number;
  pagosMensuales: Array<{ mes: number; anio: number }>;
};

export type PlazoVencido = {
  arrendatarioId: number;
  nombre: string;
  piso: number;
  habitacion: number;
  mes: number;
  anio: number;
};

export type AvisoPayload = {
  titulo: string;
  cuerpo: string;
  url: string;
  tag: string;
};

/** RN-020: solo se avisan plazos que vencieron hoy o hasta 2 días atrás (por si falló una corrida). */
export const DIAS_DE_MARGEN = 2;

const DIA_MS = 24 * 60 * 60 * 1000;

const MESES = [
  "", "enero", "febrero", "marzo", "abril", "mayo", "junio",
  "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre",
];

/**
 * Primer día (a las 00:00 de Chile, como día calendario UTC) en que el mes `mes/anio`
 * sin pago se ve en rojo. Refleja la grilla: durante el mes el rojo llega con
 * `hoy >= día de pago`; si el día de pago no existe en ese mes (29-31), el mes queda
 * como deuda vencida desde el día 1 del mes siguiente (`tieneDeudaVencida`).
 */
function primerDiaEnRojo(anio: number, mes: number, diaPago: number): number {
  return Math.min(Date.UTC(anio, mes - 1, diaPago), Date.UTC(anio, mes, 1));
}

/**
 * Plazos de pago que vencieron hoy (o dentro del margen), sin pago confirmado y sin aviso
 * previo. Cada elemento es un aviso por enviar (RN-019: uno por arrendatario y mes).
 *
 * @param yaAvisados  Avisos ya enviados (arrendatario + mes + año); no se repiten.
 * @param hoy         Fecha actual; se interpreta en zona horaria de Chile (Vercel corre en UTC).
 */
export function plazosVencidosRecientes(
  arrendatarios: ArrendatarioParaAviso[],
  hoy: Date,
  yaAvisados: ReadonlyArray<{ arrendatarioId: number; mes: number; anio: number }>,
  margenDias: number = DIAS_DE_MARGEN
): PlazoVencido[] {
  const h = ymdEnChile(hoy);
  const hoyMs = Date.UTC(h.anio, h.mes - 1, h.dia);
  const desdeMs = hoyMs - margenDias * DIA_MS;
  const avisados = new Set(yaAvisados.map((a) => `${a.arrendatarioId}-${a.anio}-${a.mes}`));

  // Un vencimiento reciente pertenece al mes en curso o al anterior (un día de pago 29-31
  // en un mes corto vence recién el día 1 del mes siguiente).
  const mesAnterior = h.mes === 1 ? { anio: h.anio - 1, mes: 12 } : { anio: h.anio, mes: h.mes - 1 };
  const candidatos = [mesAnterior, { anio: h.anio, mes: h.mes }];

  const resultado: PlazoVencido[] = [];
  for (const arr of arrendatarios) {
    if (arr.estado !== "activo") continue;

    const e = ymdEnChile(arr.fechaEntrada);
    const entradaMs = Date.UTC(e.anio, e.mes - 1, e.dia);

    for (const c of candidatos) {
      const rojoDesdeMs = primerDiaEnRojo(c.anio, c.mes, arr.fechaPagoVig);
      if (rojoDesdeMs > hoyMs) continue; // todavía no vence
      if (rojoDesdeMs < desdeMs) continue; // venció hace demasiado: no se avisa el pasado (RN-020)
      if (rojoDesdeMs < entradaMs) continue; // venció antes de que la persona entrara
      if (arr.pagosMensuales.some((p) => p.mes === c.mes && p.anio === c.anio)) continue; // ya pagó
      if (avisados.has(`${arr.id}-${c.anio}-${c.mes}`)) continue; // ya se avisó (RN-019)

      resultado.push({
        arrendatarioId: arr.id,
        nombre: arr.nombre,
        piso: arr.piso,
        habitacion: arr.habitacion,
        mes: c.mes,
        anio: c.anio,
      });
    }
  }
  return resultado;
}

/** Texto de la notificación. No lleva montos ni teléfono: aparece en la pantalla de bloqueo. */
export function construirAviso(p: PlazoVencido): AvisoPayload {
  return {
    titulo: "Venció el plazo de pago",
    cuerpo: `${p.nombre} · Hab. ${p.habitacion} (piso ${p.piso}). Sin pago confirmado de ${MESES[p.mes]}.`,
    url: `/arrendatarios/${p.arrendatarioId}`,
    tag: `vencido-${p.arrendatarioId}-${p.anio}-${p.mes}`,
  };
}

// ---------------------------------------------------------------------------------------
// Compromiso de pago (AL-010, RN-022): una prórroga TEMPORAL es "la persona se comprometió
// a pagar ese día". Cuando la fecha llega y el mes sigue sin pago confirmado, se avisa.
// ---------------------------------------------------------------------------------------

/** Prórroga tal como la lee el aviso de compromiso (permite testear sin DB). */
export type ProrrogaParaAviso = {
  id: number;
  tipo: string; // "temporal" | "permanente"
  nuevaFechaPago: Date;
  createdAt: Date;
};

export type ArrendatarioParaCompromiso = {
  id: number;
  nombre: string;
  piso: number;
  habitacion: number;
  estado: string;
  pagosMensuales: Array<{ mes: number; anio: number }>;
  /** TODAS sus prórrogas: hace falta ver las posteriores para saber si una quedó reemplazada. */
  prorrogas: ProrrogaParaAviso[];
};

export type CompromisoDePago = {
  prorrogaId: number;
  arrendatarioId: number;
  nombre: string;
  piso: number;
  habitacion: number;
  /** Día, mes y año de la fecha comprometida, en hora de Chile. */
  dia: number;
  mes: number;
  anio: number;
};

/** Una prórroga posterior pisa a la anterior; con la misma hora de registro gana el id mayor. */
function esPosterior(a: ProrrogaParaAviso, b: ProrrogaParaAviso): boolean {
  const ta = a.createdAt.getTime();
  const tb = b.createdAt.getTime();
  return ta > tb || (ta === tb && a.id > b.id);
}

/**
 * Prórrogas temporales cuya fecha comprometida cayó hoy (o dentro del margen), con el mes de
 * esa fecha todavía sin PagoMensual y sin aviso previo. Cada elemento es un aviso por enviar.
 *
 * - Solo arrendatarios `activo` (RN-022).
 * - "Mes de la fecha" = el mes de `nuevaFechaPago` en hora de Chile: es el mes que debe seguir
 *   sin pago (igual que la lista de prórrogas, que descarta las temporales de meses pagados).
 * - Una prórroga REEMPLAZADA no avisa: la pisa una permanente posterior, o una temporal
 *   posterior del mismo mes (la persona cambió la fecha). Es la misma regla de "prórroga
 *   vigente" del cron de WhatsApp: gana la más reciente.
 * - Una sola vez por prórroga (`yaAvisados`); el margen cubre una corrida fallida (RN-020).
 *
 * @param hoy  Se interpreta en zona horaria de Chile (Vercel corre en UTC).
 */
export function compromisosDePagoRecientes(
  arrendatarios: ArrendatarioParaCompromiso[],
  hoy: Date,
  yaAvisados: ReadonlyArray<{ prorrogaId: number }>,
  margenDias: number = DIAS_DE_MARGEN
): CompromisoDePago[] {
  const h = ymdEnChile(hoy);
  const hoyMs = Date.UTC(h.anio, h.mes - 1, h.dia);
  const desdeMs = hoyMs - margenDias * DIA_MS;
  const avisados = new Set(yaAvisados.map((a) => a.prorrogaId));

  const resultado: CompromisoDePago[] = [];
  for (const arr of arrendatarios) {
    if (arr.estado !== "activo") continue;

    for (const p of arr.prorrogas) {
      if (p.tipo !== "temporal") continue;
      if (avisados.has(p.id)) continue; // ya se avisó (una sola vez por prórroga)

      const f = ymdEnChile(p.nuevaFechaPago);
      const fechaMs = Date.UTC(f.anio, f.mes - 1, f.dia);
      if (fechaMs > hoyMs) continue; // todavía no llega la fecha
      if (fechaMs < desdeMs) continue; // pasó hace demasiado: no se avisa el pasado
      if (arr.pagosMensuales.some((pm) => pm.mes === f.mes && pm.anio === f.anio)) continue; // ya pagó

      const reemplazada = arr.prorrogas.some((q) => {
        if (q.id === p.id || !esPosterior(q, p)) return false;
        if (q.tipo === "permanente") return true;
        if (q.tipo !== "temporal") return false;
        const fq = ymdEnChile(q.nuevaFechaPago);
        return fq.mes === f.mes && fq.anio === f.anio;
      });
      if (reemplazada) continue;

      resultado.push({
        prorrogaId: p.id,
        arrendatarioId: arr.id,
        nombre: arr.nombre,
        piso: arr.piso,
        habitacion: arr.habitacion,
        dia: f.dia,
        mes: f.mes,
        anio: f.anio,
      });
    }
  }
  return resultado;
}

/**
 * Rango de `nuevaFechaPago` que vale la pena leer de la base: filtro GRUESO, con un día de holgura a
 * cada lado (`hasta` excluido). El filtro exacto, en hora de Chile, es `compromisosDePagoRecientes`;
 * esta ventana nunca puede dejar fuera algo que ese filtro incluiría (lo fija un test de propiedad),
 * porque una prórroga fuera de la ventana no se evalúa y su aviso se perdería.
 */
export function ventanaDeCompromisos(
  hoy: Date,
  margenDias: number = DIAS_DE_MARGEN
): { desde: Date; hasta: Date } {
  const h = ymdEnChile(hoy);
  return {
    desde: new Date(Date.UTC(h.anio, h.mes - 1, h.dia - margenDias - 1)),
    hasta: new Date(Date.UTC(h.anio, h.mes - 1, h.dia + 2)),
  };
}

/** Texto de la notificación. No lleva montos ni teléfono: aparece en la pantalla de bloqueo (RN-021). */
export function construirAvisoCompromiso(c: CompromisoDePago): AvisoPayload {
  return {
    titulo: "Compromiso de pago",
    cuerpo: `${c.nombre} · Hab. ${c.habitacion} (piso ${c.piso}). Se comprometió a pagar el ${c.dia} de ${MESES[c.mes]} y aún no hay pago confirmado.`,
    url: `/arrendatarios/${c.arrendatarioId}`,
    tag: `compromiso-${c.prorrogaId}`,
  };
}
