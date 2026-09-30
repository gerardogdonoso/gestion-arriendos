// Tests del envío de avisos push — AL-009, CB-009
// `web-push` se simula: aquí se prueba QUÉ se le pide y cómo se interpreta la respuesta,
// no la red. La entrega real a un iPhone solo se puede comprobar en el teléfono.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("web-push", () => ({
  default: { setVapidDetails: vi.fn(), sendNotification: vi.fn() },
}));

import webpush from "web-push";
import type { AvisoPayload } from "@/lib/negocio/avisos";
import { clavePublicaVapid, enviarPush, vapidConfigurado } from "./enviar";

const sendNotification = vi.mocked(webpush.sendNotification);
const setVapidDetails = vi.mocked(webpush.setVapidDetails);

const SUB = { endpoint: "https://web.push.apple.com/abc123", p256dh: "clave-p256dh", auth: "clave-auth" };
const AVISO: AvisoPayload = {
  titulo: "Venció el plazo de pago",
  cuerpo: "Daniel · Hab. 15 (piso 1). Sin pago confirmado de septiembre.",
  url: "/arrendatarios/20",
  tag: "vencido-20-2026-9",
};

function configurar(extra: Record<string, string> = {}) {
  vi.stubEnv("VAPID_PUBLIC_KEY", "PUBLICA");
  vi.stubEnv("VAPID_PRIVATE_KEY", "PRIVADA-SECRETA");
  vi.stubEnv("VAPID_SUBJECT", "https://arriendos.example.com");
  for (const [k, v] of Object.entries(extra)) vi.stubEnv(k, v);
}

beforeEach(() => {
  vi.stubEnv("VAPID_PUBLIC_KEY", "");
  vi.stubEnv("VAPID_PRIVATE_KEY", "");
  vi.stubEnv("VAPID_SUBJECT", "");
  vi.stubEnv("VERCEL_PROJECT_PRODUCTION_URL", "");
  sendNotification.mockReset();
  setVapidDetails.mockReset();
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("vapidConfigurado / clavePublicaVapid", () => {
  it("sin variables: no está configurado y no hay clave pública", () => {
    expect(vapidConfigurado()).toBe(false);
    expect(clavePublicaVapid()).toBeUndefined();
  });

  it("con las claves y el contacto: configurado", () => {
    configurar();

    expect(vapidConfigurado()).toBe(true);
    expect(clavePublicaVapid()).toBe("PUBLICA");
  });

  it("sin VAPID_SUBJECT usa el dominio de producción de Vercel (no exige poner un correo)", async () => {
    configurar({ VAPID_SUBJECT: "", VERCEL_PROJECT_PRODUCTION_URL: "arriendos.vercel.app" });
    sendNotification.mockResolvedValue({ statusCode: 201, body: "", headers: {} });

    await enviarPush(SUB, AVISO);

    expect(vapidConfigurado()).toBe(true);
    expect(setVapidDetails).toHaveBeenCalledWith("https://arriendos.vercel.app", "PUBLICA", "PRIVADA-SECRETA");
  });

  it("con las claves pero sin ningún contacto: NO está configurado", () => {
    configurar({ VAPID_SUBJECT: "" });

    expect(vapidConfigurado()).toBe(false);
  });
});

describe("enviarPush", () => {
  it("pide a web-push enviar el aviso cifrado, con vigencia de 12 horas y prioridad alta", async () => {
    configurar();
    sendNotification.mockResolvedValue({ statusCode: 201, body: "", headers: {} });

    const r = await enviarPush(SUB, AVISO);

    expect(r).toEqual({ estado: "aceptada" });
    expect(setVapidDetails).toHaveBeenCalledWith("https://arriendos.example.com", "PUBLICA", "PRIVADA-SECRETA");
    expect(sendNotification).toHaveBeenCalledWith(
      { endpoint: SUB.endpoint, keys: { p256dh: SUB.p256dh, auth: SUB.auth } },
      JSON.stringify(AVISO),
      { TTL: 43200, urgency: "high" }
    );
  });

  it("404 y 410 significan que el dispositivo ya no existe (CB-009)", async () => {
    configurar();

    sendNotification.mockRejectedValueOnce(Object.assign(new Error("Gone"), { statusCode: 410 }));
    expect(await enviarPush(SUB, AVISO)).toEqual({ estado: "expirada", codigo: 410 });

    sendNotification.mockRejectedValueOnce(Object.assign(new Error("Not found"), { statusCode: 404 }));
    expect(await enviarPush(SUB, AVISO)).toEqual({ estado: "expirada", codigo: 404 });
  });

  it("un 5xx es una falla transitoria: devuelve error con el código y NO marca el dispositivo como caducado", async () => {
    configurar();
    sendNotification.mockRejectedValue(
      Object.assign(new Error("Received unexpected response code"), { statusCode: 503, body: "servicio no disponible" })
    );

    const r = await enviarPush(SUB, AVISO);

    expect(r).toMatchObject({ estado: "error", codigo: 503 });
    expect(r.estado === "error" && r.detalle).toContain("servicio no disponible");
  });

  it("un error de red (sin código) tampoco lanza: devuelve error", async () => {
    configurar();
    sendNotification.mockRejectedValue(new Error("getaddrinfo ENOTFOUND"));

    const r = await enviarPush(SUB, AVISO);

    expect(r).toMatchObject({ estado: "error" });
    expect(r.estado === "error" && r.codigo).toBeUndefined();
  });

  it("el detalle del error nunca incluye la clave privada ni la dirección del dispositivo", async () => {
    configurar();
    sendNotification.mockRejectedValue(Object.assign(new Error("boom"), { statusCode: 500, body: "fallo" }));

    const r = await enviarPush(SUB, AVISO);
    const texto = JSON.stringify(r);

    expect(texto).not.toContain("PRIVADA-SECRETA");
    expect(texto).not.toContain(SUB.endpoint);
  });

  it("sin claves configuradas no lanza ni llama a la red: devuelve error explicando qué falta", async () => {
    const r = await enviarPush(SUB, AVISO);

    expect(sendNotification).not.toHaveBeenCalled();
    expect(r).toMatchObject({ estado: "error" });
    expect(r.estado === "error" && r.detalle).toContain("Faltan las claves de avisos");
  });
});
