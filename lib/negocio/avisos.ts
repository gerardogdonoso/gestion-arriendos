// Aviso push "venció el plazo de pago" — decide A QUIÉN avisar y qué decir.
// BRD: AL-009, PR-009, RN-019, RN-020, RN-021, CE-006 | SPEC §5.7b
//
// "Vencido" significa lo mismo que el rojo de la grilla (DA-010): llegó el día de pago
// vigente (`fechaPagoVig`) sin PagoMensual de ese mes. Se usa la misma fecha y la misma
// cuenta que `calcularEstadoPago` (semaforo.ts); la prórroga temporal no mueve el rojo.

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
