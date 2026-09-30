// Tests de validación del registro de dispositivos — AL-009, DA-017

import { describe, expect, it } from "vitest";
import { errorDeEndpoint, validarSuscripcion } from "./push";

// Claves con la forma real de una suscripción: p256dh = 65 bytes (87 caracteres), auth = 16 bytes (22).
const P256DH = "BLc4xRzKlKORKWlbdgFaBrrPK3ydWAHo4M0gs0i1oEKgPpWC5cW8OCzVrOQRv-1npXRWk8udnW3oYhIO4475rds";
const AUTH = "5I2Bu2oKdyy9CwL8QVF0NQ";
const APPLE = "https://web.push.apple.com/QGxUwNn1sWs0fK3o7sVgZk2x9Zg";

describe("errorDeEndpoint", () => {
  it("acepta las direcciones de los servicios de Apple, Google y Mozilla", () => {
    expect(errorDeEndpoint(APPLE)).toBeNull();
    expect(errorDeEndpoint("https://fcm.googleapis.com/fcm/send/abc:APA91b")).toBeNull();
    expect(errorDeEndpoint("https://updates.push.services.mozilla.com/wpush/v2/gAAAA")).toBeNull();
  });

  it.each([
    ["http (sin cifrar)", "http://web.push.apple.com/abc"],
    ["localhost", "https://localhost/abc"],
    ["una IP", "https://192.168.1.10/abc"],
    ["una IP pública", "https://8.8.8.8/abc"],
    ["una IPv6", "https://[::1]/abc"],
    ["un host interno sin punto", "https://intranet/abc"],
    ["esquema javascript", "javascript:alert(1)"],
    ["con usuario y clave", "https://user:pass@web.push.apple.com/abc"],
    ["texto que no es URL", "no-es-una-url"],
    ["vacío", ""],
  ])("rechaza %s", (_motivo, valor) => {
    expect(errorDeEndpoint(valor)).not.toBeNull();
  });

  it("rechaza lo que no es texto y las direcciones demasiado largas", () => {
    expect(errorDeEndpoint(undefined)).not.toBeNull();
    expect(errorDeEndpoint(123)).not.toBeNull();
    expect(errorDeEndpoint(`https://web.push.apple.com/${"a".repeat(1000)}`)).not.toBeNull();
  });
});

describe("validarSuscripcion", () => {
  it("acepta lo que entrega PushSubscription.toJSON()", () => {
    const r = validarSuscripcion({ endpoint: APPLE, expirationTime: null, keys: { p256dh: P256DH, auth: AUTH } });

    expect(r).toEqual({ valido: true, datos: { endpoint: APPLE, p256dh: P256DH, auth: AUTH } });
  });

  it.each([
    ["sin cuerpo", null],
    ["cuerpo que no es objeto", "texto"],
    ["sin endpoint", { keys: { p256dh: P256DH, auth: AUTH } }],
    ["sin claves", { endpoint: APPLE }],
    ["claves que no son objeto", { endpoint: APPLE, keys: "x" }],
    ["sin p256dh", { endpoint: APPLE, keys: { auth: AUTH } }],
    ["sin auth", { endpoint: APPLE, keys: { p256dh: P256DH } }],
    ["p256dh con caracteres inválidos", { endpoint: APPLE, keys: { p256dh: `${P256DH.slice(0, 80)}!!!!!!!`, auth: AUTH } }],
    ["p256dh demasiado corta", { endpoint: APPLE, keys: { p256dh: "abc", auth: AUTH } }],
    ["auth demasiado corta", { endpoint: APPLE, keys: { p256dh: P256DH, auth: "abc" } }],
    ["auth demasiado larga", { endpoint: APPLE, keys: { p256dh: P256DH, auth: "a".repeat(60) } }],
    ["endpoint inseguro", { endpoint: "http://web.push.apple.com/abc", keys: { p256dh: P256DH, auth: AUTH } }],
  ])("rechaza: %s", (_motivo, cuerpo) => {
    const r = validarSuscripcion(cuerpo);

    expect(r.valido).toBe(false);
    if (!r.valido) expect(r.error).toContain("DA-017"); // cita la regla para trazabilidad
  });
});
