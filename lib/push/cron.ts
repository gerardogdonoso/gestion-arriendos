// Reparto de los avisos push (vencimiento de plazo y compromiso de pago) a los dispositivos registrados.
// BRD: AL-009, AL-010, PR-009, PR-011, RN-019, RN-021, RN-022, CB-009, CB-010, CB-011 | SPEC §5.8
//
// Lógica pura: la base de datos y el envío entran como dependencias, así se prueba sin DB
// la parte delicada (que cada aviso se mande UNA sola vez, aunque dos corridas se pisen).
// Los dos avisos comparten el mismo reparto (`repartirAvisos`): lo único que cambia es la
// clave que se reserva y el texto.

import {
  construirAviso,
  construirAvisoCompromiso,
  type AvisoPayload,
  type CompromisoDePago,
  type PlazoVencido,
} from "@/lib/negocio/avisos";
import type { ResultadoEnvio, SuscripcionPush } from "@/lib/push/enviar";

export type ClavePlazo = { arrendatarioId: number; mes: number; anio: number };
export type ClaveCompromiso = { prorrogaId: number };

export type DependenciasReparto<C> = {
  /** Dispositivos registrados al iniciar la corrida. */
  suscripciones: SuscripcionPush[];
  /** Reserva el aviso (tabla AvisoVencimiento o AvisoCompromiso). Devuelve false si ya estaba reservado. */
  reservar: (clave: C) => Promise<boolean>;
  /** Devuelve la reserva para reintentar en la próxima corrida. */
  liberar: (clave: C) => Promise<void>;
  /** Borra un dispositivo que ya no existe (CB-009). */
  eliminarSuscripcion: (endpoint: string) => Promise<void>;
  enviar: (sub: SuscripcionPush, aviso: AvisoPayload) => Promise<ResultadoEnvio>;
};

export type DependenciasAvisos = DependenciasReparto<ClavePlazo>;
export type DependenciasCompromisos = DependenciasReparto<ClaveCompromiso>;

export type ResumenReparto = {
  detectados: number; // avisos por enviar detectados
  avisados: number; // avisos que llegaron a al menos un dispositivo
  sinEntregar: number; // avisos que no llegaron a ninguno (se reintentan mientras estén en el margen)
  yaAvisadosPorOtraCorrida: number;
  entregas: number; // avisos aceptados por el servicio de Apple/Google
  suscripcionesEliminadas: number;
  errores: string[];
};

export type ResumenAvisos = Omit<ResumenReparto, "detectados"> & {
  plazos: number; // plazos vencidos detectados
};

type AvisoPorEnviar<C> = { clave: C; aviso: AvisoPayload; etiqueta: string };

async function repartirAvisos<C>(
  items: AvisoPorEnviar<C>[],
  deps: DependenciasReparto<C>
): Promise<ResumenReparto> {
  const resumen: ResumenReparto = {
    detectados: items.length,
    avisados: 0,
    sinEntregar: 0,
    yaAvisadosPorOtraCorrida: 0,
    entregas: 0,
    suscripcionesEliminadas: 0,
    errores: [],
  };

  let activas = [...deps.suscripciones];

  for (const { clave, aviso, etiqueta } of items) {
    // Sin dispositivos no se reserva ni se envía nada (CB-010): activar más tarde no
    // dispara avisos viejos.
    if (activas.length === 0) {
      resumen.sinEntregar++;
      continue;
    }

    // Reservar ANTES de enviar: si otra corrida se adelantó, no se envía dos veces (RN-019, RN-022).
    if (!(await deps.reservar(clave))) {
      resumen.yaAvisadosPorOtraCorrida++;
      continue;
    }

    let aceptadas = 0;

    for (const sub of [...activas]) {
      // `enviarPush` no lanza por contrato, pero si algo lanzara, el aviso ya está reservado: un
      // dispositivo con problemas no puede dejarlo reservado sin enviar. Cuenta como falla de ese
      // dispositivo y se sigue con los demás.
      let r: ResultadoEnvio;
      try {
        r = await deps.enviar(sub, aviso);
      } catch (e) {
        r = { estado: "error", detalle: e instanceof Error ? e.message : String(e) };
      }

      if (r.estado === "aceptada") {
        aceptadas++;
      } else if (r.estado === "expirada") {
        // Dejar de usar el dispositivo caducado en esta corrida pase lo que pase. Borrarlo es
        // limpieza: si falla (la base se cayó un instante), no debe frenar la entrega a los demás
        // dispositivos ni dejar el aviso reservado sin enviar; mañana se vuelve a intentar (CB-009).
        activas = activas.filter((s) => s.endpoint !== sub.endpoint);
        try {
          await deps.eliminarSuscripcion(sub.endpoint);
          resumen.suscripcionesEliminadas++;
        } catch (e) {
          resumen.errores.push(
            `${etiqueta}: no se pudo borrar el dispositivo caducado ${e instanceof Error ? e.message : String(e)}`
          );
        }
      } else {
        resumen.errores.push(`${etiqueta}: ${r.codigo ?? "sin código"} ${r.detalle}`);
      }
    }

    if (aceptadas > 0) {
      resumen.avisados++;
      resumen.entregas += aceptadas;
    } else {
      // Ningún dispositivo lo recibió (CB-011): se libera para reintentar en la próxima corrida.
      await deps.liberar(clave);
      resumen.sinEntregar++;
    }
  }

  return resumen;
}

/** Avisos de "venció el plazo de pago" (AL-009). */
export async function enviarAvisosDeVencimiento(
  plazos: PlazoVencido[],
  deps: DependenciasAvisos
): Promise<ResumenAvisos> {
  const { detectados, ...resto } = await repartirAvisos(
    plazos.map((p) => ({
      clave: { arrendatarioId: p.arrendatarioId, mes: p.mes, anio: p.anio },
      aviso: construirAviso(p),
      etiqueta: `Arrendatario ${p.arrendatarioId}, ${p.mes}/${p.anio}`,
    })),
    deps
  );
  return { plazos: detectados, ...resto };
}

/** Avisos de "se comprometió a pagar" (AL-010): una prórroga temporal cuya fecha llegó sin pago. */
export async function enviarAvisosDeCompromiso(
  compromisos: CompromisoDePago[],
  deps: DependenciasCompromisos
): Promise<ResumenReparto> {
  return repartirAvisos(
    compromisos.map((c) => ({
      clave: { prorrogaId: c.prorrogaId },
      aviso: construirAvisoCompromiso(c),
      etiqueta: `Arrendatario ${c.arrendatarioId}, compromiso del ${c.dia}/${c.mes}/${c.anio}`,
    })),
    deps
  );
}
