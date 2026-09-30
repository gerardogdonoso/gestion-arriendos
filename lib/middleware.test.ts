// Tests del middleware de login para las rutas de avisos — G-11, AL-009
// Se asegura que las rutas nuevas exijan sesión y que SOLO el cron quede abierto (con su propio secreto).

import { NextRequest } from "next/server";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { config, middleware } from "../middleware";
import { COOKIE_NAME, signSession } from "./auth";

let sesionValida = "";

beforeAll(async () => {
  vi.stubEnv("SESSION_SECRET", "secreto-solo-para-tests");
  sesionValida = await signSession();
});

const pedido = (ruta: string, cookie?: string) =>
  new NextRequest(`https://arriendos.example.com${ruta}`, {
    headers: cookie ? { cookie: `${COOKIE_NAME}=${cookie}` } : {},
  });

const dejaPasar = (res: Response) => res.headers.get("x-middleware-next") === "1";

describe("middleware — rutas de avisos", () => {
  it.each(["/api/push/clave", "/api/push/suscripcion", "/api/push/prueba"])(
    "%s sin sesión responde 401",
    async (ruta) => {
      const res = await middleware(pedido(ruta));

      expect(res.status).toBe(401);
      expect(dejaPasar(res)).toBe(false);
    }
  );

  it("/avisos sin sesión lleva al login y recuerda a dónde volver", async () => {
    const res = await middleware(pedido("/avisos"));

    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toContain("/login?next=%2Favisos");
  });

  it.each(["/api/push/clave", "/api/push/suscripcion", "/api/push/prueba", "/avisos"])(
    "%s con sesión válida pasa",
    async (ruta) => {
      const res = await middleware(pedido(ruta, sesionValida));

      expect(dejaPasar(res)).toBe(true);
    }
  );

  it("una cookie falsa no da acceso", async () => {
    const res = await middleware(pedido("/api/push/prueba", "abc.def"));

    expect(res.status).toBe(401);
  });
});

describe("middleware — el cron queda abierto (lo protege CRON_SECRET, no la cookie)", () => {
  it.each(["/api/push/cron", "/api/alertas/cron"])("%s pasa sin sesión", async (ruta) => {
    const res = await middleware(pedido(ruta));

    expect(dejaPasar(res)).toBe(true);
  });

  it("una ruta parecida al cron NO queda abierta", async () => {
    const res = await middleware(pedido("/api/push/cronx"));

    expect(res.status).toBe(401);
  });
});

describe("middleware — qué rutas revisa (matcher)", () => {
  const revisa = (ruta: string) => new RegExp(`^${config.matcher[0]}$`).test(ruta);

  it("el service worker (sw.js) se descarga sin pasar por el login", () => {
    expect(revisa("/sw.js")).toBe(false);
  });

  it("las pantallas y APIs de avisos sí pasan por el login", () => {
    expect(revisa("/avisos")).toBe(true);
    expect(revisa("/api/push/prueba")).toBe(true);
  });
});
