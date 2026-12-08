// Tests del cron de avisos push a nivel de RUTA — AL-009, AL-010, RN-019, RN-022, CB-010, CB-011
// La base de datos y el envío se simulan: aquí se prueba el CABLEADO de la ruta (qué consulta,
// qué reserva y en qué orden), que los tests puros de `avisos.test.ts` y `cron.test.ts` no ven.
// La entrega real a un iPhone solo se puede comprobar en el teléfono.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Prisma } from "@prisma/client";

const db = vi.hoisted(() => ({
  pushSuscripcion: { findMany: vi.fn(), deleteMany: vi.fn() },
  arrendatario: { findMany: vi.fn() },
  avisoVencimiento: { findMany: vi.fn(), create: vi.fn(), deleteMany: vi.fn() },
  avisoCompromiso: { findMany: vi.fn(), create: vi.fn(), deleteMany: vi.fn() },
}));
vi.mock("@/lib/db", () => ({ prisma: db }));

const push = vi.hoisted(() => ({ enviarPush: vi.fn(), vapidConfigurado: vi.fn() }));
vi.mock("@/lib/push/enviar", () => push);

import { GET } from "@/app/api/push/cron/route";

const IPHONE = { endpoint: "https://web.push.apple.com/iphone", p256dh: "p1", auth: "a1" };
const PC = { endpoint: "https://fcm.googleapis.com/fcm/send/pc", p256dh: "p2", auth: "a2" };

// 20-oct-2026, 09:30 en Chile (12:30 UTC): el cron de las 12:00 UTC corre en la mañana.
const AHORA = new Date("2026-10-20T12:30:00Z");

/** Daniel se comprometió (prórroga temporal id 7) a pagar el 20-oct; octubre sigue sin pago. */
const daniel = {
  id: 20,
  nombre: "Daniel",
  piso: 1,
  habitacion: 15,
  estado: "activo",
  pagosMensuales: [1, 2, 3, 4, 5, 6, 7, 8, 9].map((mes) => ({ mes, anio: 2026 })),
  prorrogas: [
    {
      id: 7,
      tipo: "temporal",
      nuevaFechaPago: new Date("2026-10-20T12:00:00Z"),
      createdAt: new Date("2026-10-06T15:00:00Z"),
    },
  ],
};

/** Mismo Daniel visto por el aviso de vencimiento: su día de pago vigente es el 20. */
const danielParaVencimiento = {
  id: 20,
  nombre: "Daniel",
  piso: 1,
  habitacion: 15,
  estado: "activo",
  fechaEntrada: new Date("2026-01-05T12:00:00Z"),
  fechaPagoVig: 20,
  pagosMensuales: daniel.pagosMensuales,
};

let paraVencimiento: unknown[] = [];
let paraCompromiso: unknown[] = [];

function pedido(autorizado = true) {
  return new Request("http://localhost/api/push/cron", {
    headers: autorizado ? { authorization: "Bearer secreto-de-prueba" } : {},
  });
}

/** El primer arrendatario.findMany es el del vencimiento; el de compromisos pide por `prorrogas`. */
const consultasDeCompromiso = () =>
  db.arrendatario.findMany.mock.calls.filter(([args]) => args?.where?.prorrogas);

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(AHORA);
  vi.stubEnv("CRON_SECRET", "secreto-de-prueba");
  vi.resetAllMocks();

  paraVencimiento = [];
  paraCompromiso = [];

  push.vapidConfigurado.mockReturnValue(true);
  push.enviarPush.mockResolvedValue({ estado: "aceptada" });
  db.pushSuscripcion.findMany.mockResolvedValue([IPHONE]);
  db.pushSuscripcion.deleteMany.mockResolvedValue({ count: 1 });
  db.arrendatario.findMany.mockImplementation(async (args: { where?: { prorrogas?: unknown } }) =>
    args?.where?.prorrogas ? paraCompromiso : paraVencimiento
  );
  db.avisoVencimiento.findMany.mockResolvedValue([]);
  db.avisoVencimiento.create.mockResolvedValue({});
  db.avisoVencimiento.deleteMany.mockResolvedValue({ count: 1 });
  db.avisoCompromiso.findMany.mockResolvedValue([]);
  db.avisoCompromiso.create.mockResolvedValue({});
  db.avisoCompromiso.deleteMany.mockResolvedValue({ count: 1 });
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

const silenciarErrores = () => vi.spyOn(console, "error").mockImplementation(() => {});

describe("GET /api/push/cron — entrada", () => {
  it("sin el secreto del cron responde 401 y no toca la base", async () => {
    silenciarErrores();

    const res = await GET(pedido(false));

    expect(res.status).toBe(401);
    expect(db.pushSuscripcion.findMany).not.toHaveBeenCalled();
  });

  it("sin claves VAPID responde 500 y no toca la base", async () => {
    silenciarErrores();
    push.vapidConfigurado.mockReturnValue(false);

    const res = await GET(pedido());

    expect(res.status).toBe(500);
    expect(db.pushSuscripcion.findMany).not.toHaveBeenCalled();
  });

  it("CB-010: sin dispositivos no consulta arrendatarios, no reserva y no envía", async () => {
    db.pushSuscripcion.findMany.mockResolvedValue([]);
    paraCompromiso = [daniel];

    const res = await GET(pedido());
    const cuerpo = await res.json();

    expect(res.status).toBe(200);
    expect(cuerpo.data).toMatchObject({ dispositivos: 0, plazos: 0, compromisos: { detectados: 0 } });
    expect(db.arrendatario.findMany).not.toHaveBeenCalled();
    expect(db.avisoCompromiso.create).not.toHaveBeenCalled();
    expect(push.enviarPush).not.toHaveBeenCalled();
  });
});

describe("GET /api/push/cron — compromiso de pago", () => {
  it("el día comprometido reserva la prórroga y envía «Compromiso de pago» al dispositivo", async () => {
    paraCompromiso = [daniel];

    const res = await GET(pedido());
    const cuerpo = await res.json();

    expect(res.status).toBe(200);
    expect(db.avisoCompromiso.create).toHaveBeenCalledWith({ data: { prorrogaId: 7 } });
    expect(push.enviarPush).toHaveBeenCalledTimes(1);
    expect(push.enviarPush).toHaveBeenCalledWith(
      IPHONE,
      expect.objectContaining({
        titulo: "Compromiso de pago",
        url: "/arrendatarios/20",
        tag: "compromiso-7",
        cuerpo: "Daniel · Hab. 15 (piso 1). Se comprometió a pagar el 20 de octubre y aún no hay pago confirmado.",
      })
    );
    expect(cuerpo.data.compromisos).toMatchObject({ detectados: 1, avisados: 1, entregas: 1, errores: [] });
    expect(cuerpo.data.plazos).toBe(0); // el aviso de vencimiento no se mezcla
  });

  it("pide solo arrendatarios activos con una prórroga temporal en la ventana de fechas, con TODAS sus prórrogas", async () => {
    await GET(pedido());

    const consultas = consultasDeCompromiso();
    expect(consultas).toHaveLength(1);
    const args = consultas[0][0];
    expect(args.where.estado).toBe("activo");
    expect(args.where.prorrogas.some.tipo).toBe("temporal");
    // Hoy 20-oct y margen de 2 días, con un día de holgura a cada lado: del 17 (incluido) al 22 (excluido).
    expect(args.where.prorrogas.some.nuevaFechaPago.gte).toEqual(new Date(Date.UTC(2026, 9, 17)));
    expect(args.where.prorrogas.some.nuevaFechaPago.lt).toEqual(new Date(Date.UTC(2026, 9, 22)));
    // Sin filtro: una prórroga posterior (fuera de la ventana) puede haber reemplazado a la que vence hoy.
    expect(args.select.prorrogas.where).toBeUndefined();
    // RN-023: sin `anuladaEn` la función no sabría que una prórroga fue anulada y avisaría igual.
    expect(args.select.prorrogas.select.anuladaEn).toBe(true);
  });

  it("si la persona ya pagó octubre, no reserva ni envía", async () => {
    paraCompromiso = [{ ...daniel, pagosMensuales: [...daniel.pagosMensuales, { mes: 10, anio: 2026 }] }];

    const res = await GET(pedido());
    const cuerpo = await res.json();

    expect(db.avisoCompromiso.create).not.toHaveBeenCalled();
    expect(push.enviarPush).not.toHaveBeenCalled();
    expect(cuerpo.data.compromisos.detectados).toBe(0);
  });

  it("una prórroga ya avisada (AvisoCompromiso) no se reserva ni se envía de nuevo", async () => {
    paraCompromiso = [daniel];
    db.avisoCompromiso.findMany.mockResolvedValue([{ prorrogaId: 7 }]);

    await GET(pedido());

    expect(db.avisoCompromiso.create).not.toHaveBeenCalled();
    expect(push.enviarPush).not.toHaveBeenCalled();
  });

  it("RN-022: si otra corrida se adelantó (P2002 en la reserva), no lo envía y la ruta sigue en 200", async () => {
    paraCompromiso = [daniel];
    db.avisoCompromiso.create.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError("Unique constraint failed", { code: "P2002", clientVersion: "test" })
    );

    const res = await GET(pedido());
    const cuerpo = await res.json();

    expect(res.status).toBe(200);
    expect(push.enviarPush).not.toHaveBeenCalled();
    expect(cuerpo.data.compromisos).toMatchObject({ avisados: 0, yaAvisadosPorOtraCorrida: 1 });
  });

  it("otro error al reservar NO se traga: la ruta responde 500", async () => {
    silenciarErrores();
    paraCompromiso = [daniel];
    db.avisoCompromiso.create.mockRejectedValue(new Error("se cayó la base"));

    const res = await GET(pedido());

    expect(res.status).toBe(500);
    expect(push.enviarPush).not.toHaveBeenCalled();
  });

  it("CB-011: si ningún dispositivo lo recibe, libera la reserva de ESA prórroga para reintentar mañana", async () => {
    paraCompromiso = [daniel];
    push.enviarPush.mockResolvedValue({ estado: "error", codigo: 500, detalle: "falla transitoria" });
    silenciarErrores();

    const res = await GET(pedido());
    const cuerpo = await res.json();

    expect(db.avisoCompromiso.deleteMany).toHaveBeenCalledWith({ where: { prorrogaId: 7 } });
    expect(cuerpo.data.compromisos).toMatchObject({ avisados: 0, sinEntregar: 1 });
  });
});

describe("GET /api/push/cron — convivencia con el aviso de vencimiento", () => {
  it("el aviso de vencimiento sale PRIMERO y el de compromiso después (un fallo del nuevo no frena al que ya existía)", async () => {
    paraVencimiento = [danielParaVencimiento];
    paraCompromiso = [daniel];

    const res = await GET(pedido());
    const cuerpo = await res.json();

    expect(res.status).toBe(200);
    expect(db.avisoVencimiento.create).toHaveBeenCalledTimes(1);
    expect(db.avisoCompromiso.create).toHaveBeenCalledTimes(1);
    expect(db.avisoVencimiento.create.mock.invocationCallOrder[0]).toBeLessThan(
      db.avisoCompromiso.create.mock.invocationCallOrder[0]
    );
    const titulos = push.enviarPush.mock.calls.map(([, aviso]) => aviso.titulo);
    expect(titulos).toEqual(["Venció el plazo de pago", "Compromiso de pago"]);
    // La respuesta del vencimiento conserva sus claves y valores; solo se agrega `compromisos`.
    expect(cuerpo.data).toMatchObject({
      dispositivos: 1,
      plazos: 1,
      avisados: 1,
      entregas: 1,
      sinEntregar: 0,
      yaAvisadosPorOtraCorrida: 0,
      suscripcionesEliminadas: 0,
      errores: [],
      compromisos: { detectados: 1, avisados: 1 },
    });
  });

  it("si falla la parte de compromisos, el vencimiento ya salió: responde 500 y conserva su resumen", async () => {
    silenciarErrores();
    paraVencimiento = [danielParaVencimiento];
    db.avisoCompromiso.findMany.mockRejectedValue(new Error("tabla inexistente"));

    const res = await GET(pedido());
    const cuerpo = await res.json();

    expect(res.status).toBe(500);
    expect(cuerpo.error).toMatch(/compromiso/i);
    expect(cuerpo.data).toMatchObject({ plazos: 1, avisados: 1 });
    expect(push.enviarPush).toHaveBeenCalledTimes(1); // el de vencimiento
  });

  it("relee los dispositivos antes de los compromisos: uno caducado en el vencimiento no se usa de nuevo", async () => {
    paraVencimiento = [danielParaVencimiento];
    paraCompromiso = [daniel];
    db.pushSuscripcion.findMany
      .mockResolvedValueOnce([IPHONE, PC]) // al inicio
      .mockResolvedValueOnce([PC]); // tras borrar el iPhone caducado
    push.enviarPush.mockImplementation(async (sub: { endpoint: string }) =>
      sub.endpoint === IPHONE.endpoint ? { estado: "expirada", codigo: 410 } : { estado: "aceptada" }
    );

    await GET(pedido());

    expect(db.pushSuscripcion.findMany).toHaveBeenCalledTimes(2);
    expect(db.pushSuscripcion.deleteMany).toHaveBeenCalledWith({ where: { endpoint: IPHONE.endpoint } });
    const alIphoneDelCompromiso = push.enviarPush.mock.calls.filter(
      ([sub, aviso]) => sub.endpoint === IPHONE.endpoint && aviso.titulo === "Compromiso de pago"
    );
    expect(alIphoneDelCompromiso).toHaveLength(0);
  });
});

describe("GET /api/push/cron — reserva del aviso de VENCIMIENTO (código que este cambio tocó)", () => {
  it("si otra corrida se adelantó (P2002), no lo envía de nuevo y lo cuenta; la ruta sigue en 200", async () => {
    paraVencimiento = [danielParaVencimiento];
    db.avisoVencimiento.create.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError("Unique constraint failed", { code: "P2002", clientVersion: "test" })
    );

    const res = await GET(pedido());
    const cuerpo = await res.json();

    expect(res.status).toBe(200);
    expect(push.enviarPush).not.toHaveBeenCalled();
    expect(cuerpo.data).toMatchObject({ plazos: 1, avisados: 0, yaAvisadosPorOtraCorrida: 1 });
  });

  it("otro error al reservar NO se traga: la ruta responde 500 y no envía", async () => {
    silenciarErrores();
    paraVencimiento = [danielParaVencimiento];
    db.avisoVencimiento.create.mockRejectedValue(new Error("se cayó la base"));

    const res = await GET(pedido());

    expect(res.status).toBe(500);
    expect(push.enviarPush).not.toHaveBeenCalled();
  });
});

describe("GET /api/push/cron — compromisos: margen y dispositivos caducados", () => {
  it("CB-012: dos días después de la fecha (22-oct) todavía avisa; tres días después (23-oct) ya no", async () => {
    paraCompromiso = [daniel];

    vi.setSystemTime(new Date("2026-10-22T12:30:00Z"));
    const el22 = await (await GET(pedido())).json();
    expect(el22.data.compromisos).toMatchObject({ detectados: 1, avisados: 1 });
    expect(db.avisoCompromiso.create).toHaveBeenCalledWith({ data: { prorrogaId: 7 } });

    db.avisoCompromiso.create.mockClear();
    push.enviarPush.mockClear();
    vi.setSystemTime(new Date("2026-10-23T12:30:00Z"));
    const el23 = await (await GET(pedido())).json();
    expect(el23.data.compromisos.detectados).toBe(0);
    expect(db.avisoCompromiso.create).not.toHaveBeenCalled();
    expect(push.enviarPush).not.toHaveBeenCalled();
  });

  it("sin plazos vencidos, un dispositivo caducado que descubre la fase de compromisos se borra (solo ese)", async () => {
    paraCompromiso = [daniel];
    db.pushSuscripcion.findMany.mockResolvedValue([IPHONE, PC]);
    push.enviarPush.mockImplementation(async (sub: { endpoint: string }) =>
      sub.endpoint === IPHONE.endpoint ? { estado: "expirada", codigo: 410 } : { estado: "aceptada" }
    );

    const res = await GET(pedido());
    const cuerpo = await res.json();

    expect(res.status).toBe(200);
    expect(db.pushSuscripcion.deleteMany).toHaveBeenCalledTimes(1);
    expect(db.pushSuscripcion.deleteMany).toHaveBeenCalledWith({ where: { endpoint: IPHONE.endpoint } });
    expect(cuerpo.data.plazos).toBe(0);
    expect(cuerpo.data.compromisos).toMatchObject({ avisados: 1, entregas: 1, suscripcionesEliminadas: 1 });
  });

  it("si borrar el dispositivo caducado falla, el aviso igual llega al otro dispositivo y la ruta responde 200 con el error", async () => {
    silenciarErrores();
    paraCompromiso = [daniel];
    db.pushSuscripcion.findMany.mockResolvedValue([IPHONE, PC]);
    db.pushSuscripcion.deleteMany.mockRejectedValue(new Error("se cayó la base un instante"));
    push.enviarPush.mockImplementation(async (sub: { endpoint: string }) =>
      sub.endpoint === IPHONE.endpoint ? { estado: "expirada", codigo: 410 } : { estado: "aceptada" }
    );

    const res = await GET(pedido());
    const cuerpo = await res.json();

    expect(res.status).toBe(200);
    expect(cuerpo.data.compromisos).toMatchObject({ avisados: 1, entregas: 1, suscripcionesEliminadas: 0 });
    expect(cuerpo.data.compromisos.errores).toHaveLength(1);
    expect(db.avisoCompromiso.deleteMany).not.toHaveBeenCalled(); // entregado: la reserva se queda
  });

  it("lo mismo en el aviso de VENCIMIENTO: si borrar el caducado falla, igual llega al otro dispositivo", async () => {
    silenciarErrores();
    paraVencimiento = [danielParaVencimiento];
    db.pushSuscripcion.findMany.mockResolvedValue([IPHONE, PC]);
    db.pushSuscripcion.deleteMany.mockRejectedValue(new Error("se cayó la base un instante"));
    push.enviarPush.mockImplementation(async (sub: { endpoint: string }) =>
      sub.endpoint === IPHONE.endpoint ? { estado: "expirada", codigo: 410 } : { estado: "aceptada" }
    );

    const res = await GET(pedido());
    const cuerpo = await res.json();

    expect(res.status).toBe(200);
    expect(cuerpo.data).toMatchObject({ plazos: 1, avisados: 1, entregas: 1 });
    expect(db.avisoVencimiento.deleteMany).not.toHaveBeenCalled();
  });
});
