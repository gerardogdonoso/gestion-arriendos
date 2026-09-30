// Reparto de los avisos de "venció el plazo de pago" a los dispositivos registrados.
// BRD: AL-009, PR-009, RN-019, RN-021, CB-009, CB-010, CB-011 | SPEC §5.8
//
// Lógica pura: la base de datos y el envío entran como dependencias, así se prueba sin DB
// la parte delicada (que cada plazo se avise UNA sola vez, aunque dos corridas se pisen).

import { construirAviso, type AvisoPayload, type PlazoVencido } from "@/lib/negocio/avisos";
import type { ResultadoEnvio, SuscripcionPush } from "@/lib/push/enviar";

export type ClavePlazo = { arrendatarioId: number; mes: number; anio: number };

export type DependenciasAvisos = {
  /** Dispositivos registrados al iniciar la corrida. */
  suscripciones: SuscripcionPush[];
  /** Reserva el plazo (tabla AvisoVencimiento). Devuelve false si ya estaba reservado. */
  reservar: (clave: ClavePlazo) => Promise<boolean>;
  /** Devuelve la reserva para reintentar en la próxima corrida. */
  liberar: (clave: ClavePlazo) => Promise<void>;
  /** Borra un dispositivo que ya no existe (CB-009). */
  eliminarSuscripcion: (endpoint: string) => Promise<void>;
  enviar: (sub: SuscripcionPush, aviso: AvisoPayload) => Promise<ResultadoEnvio>;
};

export type ResumenAvisos = {
  plazos: number; // plazos vencidos detectados
  avisados: number; // plazos que llegaron a al menos un dispositivo
  sinEntregar: number; // plazos que no llegaron a ninguno (se reintentan mientras estén en el margen)
  yaAvisadosPorOtraCorrida: number;
  entregas: number; // avisos aceptados por el servicio de Apple/Google
  suscripcionesEliminadas: number;
  errores: string[];
};

export async function enviarAvisosDeVencimiento(
  plazos: PlazoVencido[],
  deps: DependenciasAvisos
): Promise<ResumenAvisos> {
  const resumen: ResumenAvisos = {
    plazos: plazos.length,
    avisados: 0,
    sinEntregar: 0,
    yaAvisadosPorOtraCorrida: 0,
    entregas: 0,
    suscripcionesEliminadas: 0,
    errores: [],
  };

  let activas = [...deps.suscripciones];

  for (const plazo of plazos) {
    // Sin dispositivos no se reserva ni se envía nada (CB-010): activar más tarde no
    // dispara avisos de plazos viejos.
    if (activas.length === 0) {
      resumen.sinEntregar++;
      continue;
    }

    const clave: ClavePlazo = { arrendatarioId: plazo.arrendatarioId, mes: plazo.mes, anio: plazo.anio };

    // Reservar ANTES de enviar: si otra corrida se adelantó, no se envía dos veces (RN-019).
    if (!(await deps.reservar(clave))) {
      resumen.yaAvisadosPorOtraCorrida++;
      continue;
    }

    const aviso = construirAviso(plazo);
    let aceptadas = 0;

    for (const sub of [...activas]) {
      const r = await deps.enviar(sub, aviso);
      if (r.estado === "aceptada") {
        aceptadas++;
      } else if (r.estado === "expirada") {
        await deps.eliminarSuscripcion(sub.endpoint);
        activas = activas.filter((s) => s.endpoint !== sub.endpoint);
        resumen.suscripcionesEliminadas++;
      } else {
        resumen.errores.push(
          `Arrendatario ${clave.arrendatarioId}, ${clave.mes}/${clave.anio}: ${r.codigo ?? "sin código"} ${r.detalle}`
        );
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
