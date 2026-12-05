// Tests del reparto de avisos — AL-009, RN-019, CB-009, CB-010, CB-011

import { describe, expect, it } from "vitest";
import type { AvisoPayload, CompromisoDePago, PlazoVencido } from "@/lib/negocio/avisos";
import {
  enviarAvisosDeCompromiso,
  enviarAvisosDeVencimiento,
  type ClaveCompromiso,
  type ClavePlazo,
  type DependenciasAvisos,
  type DependenciasCompromisos,
} from "./cron";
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

describe("enviarAvisosDeVencimiento — el reparto compartido no cambió lo que ya existía", () => {
  it("el error de envío sigue nombrando al arrendatario y el mes", async () => {
    const t = armar({ [IPHONE.endpoint]: FALLA });

    const r = await enviarAvisosDeVencimiento([DANIEL], t.deps);

    expect(r.errores).toEqual(["Arrendatario 20, 9/2026: 500 Received unexpected response code"]);
  });

  it("el resumen conserva sus claves (el cron las devuelve tal cual)", async () => {
    const t = armar();

    const r = await enviarAvisosDeVencimiento([DANIEL], t.deps);

    expect(Object.keys(r).sort()).toEqual(
      ["avisados", "entregas", "errores", "plazos", "sinEntregar", "suscripcionesEliminadas", "yaAvisadosPorOtraCorrida"].sort()
    );
  });
});

// ---------------------------------------------------------------------------------------
// Compromiso de pago — AL-010, RN-022, CB-009, CB-010, CB-011
// ---------------------------------------------------------------------------------------

const COMPROMISO_DANIEL: CompromisoDePago = {
  prorrogaId: 7,
  arrendatarioId: 20,
  nombre: "Daniel",
  piso: 1,
  habitacion: 15,
  dia: 20,
  mes: 10,
  anio: 2026,
};
const COMPROMISO_ANA: CompromisoDePago = {
  prorrogaId: 8,
  arrendatarioId: 3,
  nombre: "Ana",
  piso: 1,
  habitacion: 3,
  dia: 20,
  mes: 10,
  anio: 2026,
};

function armarCompromisos(
  resultados: Record<string, ResultadoEnvio> = {},
  over: Partial<DependenciasCompromisos> = {}
) {
  const reservadas: ClaveCompromiso[] = [];
  const liberadas: ClaveCompromiso[] = [];
  const eliminadas: string[] = [];
  const enviados: Array<{ endpoint: string; aviso: AvisoPayload }> = [];
  const deps: DependenciasCompromisos = {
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

describe("enviarAvisosDeCompromiso — camino feliz", () => {
  it("envía UN aviso por compromiso al dispositivo y lo deja reservado por prórroga (no se libera)", async () => {
    const t = armarCompromisos();

    const r = await enviarAvisosDeCompromiso([COMPROMISO_DANIEL], t.deps);

    expect(t.enviados).toHaveLength(1);
    expect(t.enviados[0].endpoint).toBe(IPHONE.endpoint);
    expect(t.enviados[0].aviso.titulo).toBe("Compromiso de pago");
    expect(t.enviados[0].aviso.cuerpo).toBe(
      "Daniel · Hab. 15 (piso 1). Se comprometió a pagar el 20 de octubre y aún no hay pago confirmado."
    );
    expect(t.reservadas).toEqual([{ prorrogaId: 7 }]);
    expect(t.liberadas).toEqual([]);
    expect(r).toMatchObject({ detectados: 1, avisados: 1, entregas: 1, sinEntregar: 0, errores: [] });
  });

  it("con dos dispositivos, cada compromiso llega a los dos", async () => {
    const t = armarCompromisos({}, { suscripciones: [IPHONE, PC] });

    const r = await enviarAvisosDeCompromiso([COMPROMISO_DANIEL, COMPROMISO_ANA], t.deps);

    expect(t.enviados).toHaveLength(4);
    expect(r).toMatchObject({ detectados: 2, avisados: 2, entregas: 4 });
  });

  it("sin compromisos no envía ni reserva nada", async () => {
    const t = armarCompromisos();

    const r = await enviarAvisosDeCompromiso([], t.deps);

    expect(t.enviados).toEqual([]);
    expect(t.reservadas).toEqual([]);
    expect(r.detectados).toBe(0);
  });
});

describe("enviarAvisosDeCompromiso — una sola vez (RN-022)", () => {
  it("si otra corrida ya reservó la prórroga, NO la envía de nuevo", async () => {
    const t = armarCompromisos({}, { reservar: async () => false });

    const r = await enviarAvisosDeCompromiso([COMPROMISO_DANIEL], t.deps);

    expect(t.enviados).toEqual([]);
    expect(r).toMatchObject({ avisados: 0, yaAvisadosPorOtraCorrida: 1 });
  });

  it("reserva ANTES de enviar", async () => {
    const orden: string[] = [];
    const t = armarCompromisos(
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

    await enviarAvisosDeCompromiso([COMPROMISO_DANIEL], t.deps);

    expect(orden).toEqual(["reservar", "enviar"]);
  });
});

describe("enviarAvisosDeCompromiso — dispositivos que fallan", () => {
  it("si un dispositivo caducó (410), lo elimina y sigue con los demás", async () => {
    const t = armarCompromisos({ [IPHONE.endpoint]: EXPIRADA }, { suscripciones: [IPHONE, PC] });

    const r = await enviarAvisosDeCompromiso([COMPROMISO_DANIEL], t.deps);

    expect(t.eliminadas).toEqual([IPHONE.endpoint]);
    expect(r).toMatchObject({ avisados: 1, entregas: 1, suscripcionesEliminadas: 1 });
    expect(t.liberadas).toEqual([]);
  });

  it("si falla un dispositivo pero otro lo recibe, cuenta como avisado y el error nombra a la persona y la fecha", async () => {
    const t = armarCompromisos({ [PC.endpoint]: FALLA }, { suscripciones: [IPHONE, PC] });

    const r = await enviarAvisosDeCompromiso([COMPROMISO_DANIEL], t.deps);

    expect(r.avisados).toBe(1);
    expect(r.errores).toEqual(["Arrendatario 20, compromiso del 20/10/2026: 500 Received unexpected response code"]);
    expect(t.liberadas).toEqual([]);
  });

  it("CB-015 (igual que CB-011): si NINGÚN dispositivo lo recibe, libera la reserva de ESA prórroga para reintentar en la próxima corrida", async () => {
    const t = armarCompromisos({ [IPHONE.endpoint]: FALLA });

    const r = await enviarAvisosDeCompromiso([COMPROMISO_DANIEL], t.deps);

    expect(t.liberadas).toEqual([{ prorrogaId: 7 }]);
    expect(r).toMatchObject({ avisados: 0, sinEntregar: 1 });
    expect(t.eliminadas).toEqual([]); // una falla transitoria NO borra el dispositivo
  });

  it("si todos los dispositivos caducaron, los elimina, libera y no reserva los siguientes", async () => {
    const t = armarCompromisos({ [IPHONE.endpoint]: EXPIRADA }, { suscripciones: [IPHONE] });

    const r = await enviarAvisosDeCompromiso([COMPROMISO_DANIEL, COMPROMISO_ANA], t.deps);

    expect(t.eliminadas).toEqual([IPHONE.endpoint]);
    expect(t.liberadas).toEqual([{ prorrogaId: 7 }]);
    expect(t.reservadas).toHaveLength(1);
    expect(r).toMatchObject({ avisados: 0, sinEntregar: 2, suscripcionesEliminadas: 1 });
  });
});

describe("enviarAvisosDeCompromiso — sin dispositivos (CB-010)", () => {
  it("no envía, no reserva y no libera: activar los avisos después no dispara compromisos viejos", async () => {
    const t = armarCompromisos({}, { suscripciones: [] });

    const r = await enviarAvisosDeCompromiso([COMPROMISO_DANIEL, COMPROMISO_ANA], t.deps);

    expect(t.enviados).toEqual([]);
    expect(t.reservadas).toEqual([]);
    expect(t.liberadas).toEqual([]);
    expect(r).toMatchObject({ detectados: 2, avisados: 0, sinEntregar: 2 });
  });
});

// ---------------------------------------------------------------------------------------
// Excepciones DESPUÉS de reservar: el aviso no puede quedar reservado sin enviar (CB-011, CB-015).
// Hallazgo de la revisión del 2026-10-07: antes, un `eliminarSuscripcion` que lanzaba dejaba la fila
// reservada, el aviso sin enviar y sin reintento.
// ---------------------------------------------------------------------------------------

describe("repartir avisos — una excepción después de reservar no pierde el aviso", () => {
  const SE_CAYO = new Error("se cayó la base un instante");

  it("compromiso: si borrar el dispositivo caducado lanza, el aviso igual llega a los demás, sigue reservado y el error se registra", async () => {
    const t = armarCompromisos(
      { [IPHONE.endpoint]: EXPIRADA },
      {
        suscripciones: [IPHONE, PC],
        eliminarSuscripcion: async () => {
          throw SE_CAYO;
        },
      }
    );

    const r = await enviarAvisosDeCompromiso([COMPROMISO_DANIEL], t.deps);

    expect(t.enviados.map((e) => e.endpoint)).toEqual([IPHONE.endpoint, PC.endpoint]); // el PC sí lo recibió
    expect(r).toMatchObject({ avisados: 1, entregas: 1, sinEntregar: 0, suscripcionesEliminadas: 0 });
    expect(t.liberadas).toEqual([]); // entregado: la reserva se queda
    expect(r.errores).toEqual([
      "Arrendatario 20, compromiso del 20/10/2026: no se pudo borrar el dispositivo caducado se cayó la base un instante",
    ]);
  });

  it("vencimiento: el mismo arreglo protege al aviso que ya existía", async () => {
    const t = armar(
      { [IPHONE.endpoint]: EXPIRADA },
      {
        suscripciones: [IPHONE, PC],
        eliminarSuscripcion: async () => {
          throw SE_CAYO;
        },
      }
    );

    const r = await enviarAvisosDeVencimiento([DANIEL], t.deps);

    expect(r).toMatchObject({ avisados: 1, entregas: 1, sinEntregar: 0 });
    expect(t.liberadas).toEqual([]);
    expect(r.errores).toHaveLength(1);
  });

  it("un dispositivo caducado cuyo borrado falló no se reutiliza en los avisos siguientes de la misma corrida", async () => {
    const t = armarCompromisos(
      { [IPHONE.endpoint]: EXPIRADA },
      {
        suscripciones: [IPHONE, PC],
        eliminarSuscripcion: async () => {
          throw SE_CAYO;
        },
      }
    );

    await enviarAvisosDeCompromiso([COMPROMISO_DANIEL, COMPROMISO_ANA], t.deps);

    expect(t.enviados.filter((e) => e.endpoint === IPHONE.endpoint)).toHaveLength(1);
  });

  it("si enviar lanza, cuenta como falla de ESE dispositivo y el aviso igual llega a los demás", async () => {
    const t = armarCompromisos(
      {},
      {
        suscripciones: [IPHONE, PC],
        enviar: async (s) => {
          if (s.endpoint === IPHONE.endpoint) throw new Error("socket colgado");
          return ACEPTADA;
        },
      }
    );

    const r = await enviarAvisosDeCompromiso([COMPROMISO_DANIEL], t.deps);

    expect(r).toMatchObject({ avisados: 1, entregas: 1, sinEntregar: 0 });
    expect(r.errores).toEqual(["Arrendatario 20, compromiso del 20/10/2026: sin código socket colgado"]);
    expect(t.eliminadas).toEqual([]); // una excepción no se toma por "el dispositivo ya no existe"
  });

  it("si enviar lanza en TODOS los dispositivos, libera la reserva para reintentar en la próxima corrida", async () => {
    const t = armarCompromisos(
      {},
      {
        enviar: async () => {
          throw new Error("sin red");
        },
      }
    );

    const r = await enviarAvisosDeCompromiso([COMPROMISO_DANIEL], t.deps);

    expect(t.liberadas).toEqual([{ prorrogaId: 7 }]);
    expect(r).toMatchObject({ avisados: 0, sinEntregar: 1 });
  });
});
