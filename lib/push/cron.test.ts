// Tests del reparto de avisos — AL-009, RN-019, CB-009, CB-010, CB-011

import { describe, expect, it } from "vitest";
import type { AvisoPayload, PlazoVencido } from "@/lib/negocio/avisos";
import { enviarAvisosDeVencimiento, type ClavePlazo, type DependenciasAvisos } from "./cron";
import type { ResultadoEnvio, SuscripcionPush } from "./enviar";

const DANIEL: PlazoVencido = { arrendatarioId: 20, nombre: "Daniel", piso: 1, habitacion: 15, mes: 9, anio: 2026 };
const ANA: PlazoVencido = { arrendatarioId: 3, nombre: "Ana", piso: 1, habitacion: 3, mes: 9, anio: 2026 };

const IPHONE: SuscripcionPush = { endpoint: "https://web.push.apple.com/iphone", p256dh: "p1", auth: "a1" };
const PC: SuscripcionPush = { endpoint: "https://fcm.googleapis.com/fcm/send/pc", p256dh: "p2", auth: "a2" };

const ACEPTADA: ResultadoEnvio = { estado: "aceptada" };
const EXPIRADA: ResultadoEnvio = { estado: "expirada", codigo: 410 };
const FALLA: ResultadoEnvio = { estado: "error", codigo: 500, detalle: "Received unexpected response code" };

function armar(
  resultados: Record<string, ResultadoEnvio> = {},
  over: Partial<DependenciasAvisos> = {}
) {
  const reservadas: ClavePlazo[] = [];
  const liberadas: ClavePlazo[] = [];
  const eliminadas: string[] = [];
  const enviados: Array<{ endpoint: string; aviso: AvisoPayload }> = [];
  const deps: DependenciasAvisos = {
    suscripciones: [IPHONE],
    reservar: async (c) => {
      reservadas.push(c);
      return true;
    },
    liberar: async (c) => {
      liberadas.push(c);
    },
    eliminarSuscripcion: async (e) => {
      eliminadas.push(e);
    },
    enviar: async (s, aviso) => {
      enviados.push({ endpoint: s.endpoint, aviso });
      return resultados[s.endpoint] ?? ACEPTADA;
    },
    ...over,
  };
  return { deps, reservadas, liberadas, eliminadas, enviados };
}

describe("enviarAvisosDeVencimiento — camino feliz", () => {
  it("envía UN aviso por plazo al dispositivo y lo deja reservado (no se libera)", async () => {
    const t = armar();

    const r = await enviarAvisosDeVencimiento([DANIEL], t.deps);

    expect(t.enviados).toHaveLength(1);
    expect(t.enviados[0].endpoint).toBe(IPHONE.endpoint);
    expect(t.enviados[0].aviso.cuerpo).toBe("Daniel · Hab. 15 (piso 1). Sin pago confirmado de septiembre.");
    expect(t.reservadas).toEqual([{ arrendatarioId: 20, mes: 9, anio: 2026 }]);
    expect(t.liberadas).toEqual([]);
    expect(r).toMatchObject({ plazos: 1, avisados: 1, entregas: 1, sinEntregar: 0, errores: [] });
  });

  it("con dos dispositivos, cada plazo llega a los dos", async () => {
    const t = armar({}, { suscripciones: [IPHONE, PC] });

    const r = await enviarAvisosDeVencimiento([DANIEL, ANA], t.deps);

    expect(t.enviados).toHaveLength(4);
    expect(r).toMatchObject({ plazos: 2, avisados: 2, entregas: 4 });
  });

  it("sin plazos vencidos no envía ni reserva nada", async () => {
    const t = armar();

    const r = await enviarAvisosDeVencimiento([], t.deps);

    expect(t.enviados).toEqual([]);
    expect(t.reservadas).toEqual([]);
    expect(r.plazos).toBe(0);
  });
});

describe("enviarAvisosDeVencimiento — una sola vez (RN-019)", () => {
  it("si otra corrida ya reservó el plazo, NO lo envía de nuevo", async () => {
    const t = armar({}, { reservar: async () => false });

    const r = await enviarAvisosDeVencimiento([DANIEL], t.deps);

    expect(t.enviados).toEqual([]);
    expect(r).toMatchObject({ avisados: 0, yaAvisadosPorOtraCorrida: 1 });
  });

  it("reserva ANTES de enviar", async () => {
    const orden: string[] = [];
    const t = armar(
      {},
      {
        reservar: async () => {
          orden.push("reservar");
          return true;
        },
        enviar: async () => {
          orden.push("enviar");
          return ACEPTADA;
        },
      }
    );

    await enviarAvisosDeVencimiento([DANIEL], t.deps);

    expect(orden).toEqual(["reservar", "enviar"]);
  });
});

describe("enviarAvisosDeVencimiento — dispositivos que fallan", () => {
  it("si un dispositivo caducó (410), lo elimina y sigue con los demás", async () => {
    const t = armar({ [IPHONE.endpoint]: EXPIRADA }, { suscripciones: [IPHONE, PC] });

    const r = await enviarAvisosDeVencimiento([DANIEL], t.deps);

    expect(t.eliminadas).toEqual([IPHONE.endpoint]);
    expect(r).toMatchObject({ avisados: 1, entregas: 1, suscripcionesEliminadas: 1 });
    expect(t.liberadas).toEqual([]);
  });

  it("un dispositivo caducado no se vuelve a usar en los plazos siguientes de la misma corrida", async () => {
    const t = armar({ [IPHONE.endpoint]: EXPIRADA }, { suscripciones: [IPHONE, PC] });

    await enviarAvisosDeVencimiento([DANIEL, ANA], t.deps);

    const alIphone = t.enviados.filter((e) => e.endpoint === IPHONE.endpoint);
    expect(alIphone).toHaveLength(1); // solo el primer intento, que descubrió que caducó
    expect(t.eliminadas).toEqual([IPHONE.endpoint]); // se elimina una sola vez
  });

  it("si falla un dispositivo pero otro lo recibe, cuenta como avisado y registra el error", async () => {
    const t = armar({ [PC.endpoint]: FALLA }, { suscripciones: [IPHONE, PC] });

    const r = await enviarAvisosDeVencimiento([DANIEL], t.deps);

    expect(r.avisados).toBe(1);
    expect(r.errores).toHaveLength(1);
    expect(r.errores[0]).toContain("500");
    expect(t.liberadas).toEqual([]);
  });

  it("CB-011: si NINGÚN dispositivo lo recibe, libera la reserva para reintentar en la próxima corrida", async () => {
    const t = armar({ [IPHONE.endpoint]: FALLA });

    const r = await enviarAvisosDeVencimiento([DANIEL], t.deps);

    expect(t.liberadas).toEqual([{ arrendatarioId: 20, mes: 9, anio: 2026 }]);
    expect(r).toMatchObject({ avisados: 0, sinEntregar: 1 });
    expect(t.eliminadas).toEqual([]); // una falla transitoria NO borra el dispositivo
  });

  it("si todos los dispositivos caducaron, los elimina, libera el plazo y no reserva los siguientes", async () => {
    const t = armar({ [IPHONE.endpoint]: EXPIRADA }, { suscripciones: [IPHONE] });

    const r = await enviarAvisosDeVencimiento([DANIEL, ANA], t.deps);

    expect(t.eliminadas).toEqual([IPHONE.endpoint]);
    expect(t.liberadas).toEqual([{ arrendatarioId: 20, mes: 9, anio: 2026 }]);
    expect(t.reservadas).toHaveLength(1); // Ana ya ni se reserva: no quedan dispositivos
    expect(r).toMatchObject({ avisados: 0, sinEntregar: 2, suscripcionesEliminadas: 1 });
  });
});

describe("enviarAvisosDeVencimiento — sin dispositivos (CB-010)", () => {
  it("no envía, no reserva y no libera: activar los avisos después no dispara plazos viejos", async () => {
    const t = armar({}, { suscripciones: [] });

    const r = await enviarAvisosDeVencimiento([DANIEL, ANA], t.deps);

    expect(t.enviados).toEqual([]);
    expect(t.reservadas).toEqual([]);
    expect(t.liberadas).toEqual([]);
    expect(r).toMatchObject({ plazos: 2, avisados: 0, sinEntregar: 2 });
  });
});
