// Validación de lo que manda el teléfono al registrar un dispositivo para avisos.
// BRD: AL-009, DA-017 | SPEC §4.13 | CLAUDE.md §9 (validar en la frontera de cada API)
//
// El servidor va a hacer una petición HTTPS a la dirección (`endpoint`) que llegue aquí, así
// que se exige una URL https pública (no localhost, no una IP) para no ser usado como puente
// hacia la red interna. Solo el administrador logueado llega a estos endpoints, pero se valida igual.

export type SuscripcionValida = { endpoint: string; p256dh: string; auth: string };

export type ResultadoValidacion<T> = { valido: true; datos: T } | { valido: false; error: string };

const MAX_ENDPOINT = 1000;
const BASE64URL = /^[A-Za-z0-9_-]+={0,2}$/;

/** Devuelve null si la dirección del dispositivo es aceptable; si no, el motivo. */
export function errorDeEndpoint(valor: unknown): string | null {
  if (typeof valor !== "string" || valor.length === 0) return "Falta la dirección del dispositivo (DA-017)";
  if (valor.length > MAX_ENDPOINT) return "La dirección del dispositivo es demasiado larga (DA-017)";

  let url: URL;
  try {
    url = new URL(valor);
  } catch {
    return "La dirección del dispositivo no es válida (DA-017)";
  }

  if (url.protocol !== "https:") return "La dirección del dispositivo debe ser https (DA-017)";
  if (url.username || url.password) return "La dirección del dispositivo no es válida (DA-017)";

  const host = url.hostname.toLowerCase();
  const esIp = /^\d{1,3}(\.\d{1,3}){3}$/.test(host) || host.startsWith("[");
  if (host === "localhost" || esIp || !host.includes(".")) {
    return "La dirección del dispositivo no es válida (DA-017)";
  }
  return null;
}

/** Valida el cuerpo de `PushSubscription.toJSON()`: { endpoint, keys: { p256dh, auth } }. */
export function validarSuscripcion(body: unknown): ResultadoValidacion<SuscripcionValida> {
  if (typeof body !== "object" || body === null) return { valido: false, error: "Cuerpo inválido (DA-017)" };
  const { endpoint, keys } = body as { endpoint?: unknown; keys?: unknown };

  const errEndpoint = errorDeEndpoint(endpoint);
  if (errEndpoint) return { valido: false, error: errEndpoint };

  if (typeof keys !== "object" || keys === null) return { valido: false, error: "Faltan las claves del dispositivo (DA-017)" };
  const { p256dh, auth } = keys as { p256dh?: unknown; auth?: unknown };

  if (typeof p256dh !== "string" || !BASE64URL.test(p256dh) || p256dh.length < 60 || p256dh.length > 120) {
    return { valido: false, error: "Clave p256dh inválida (DA-017)" };
  }
  if (typeof auth !== "string" || !BASE64URL.test(auth) || auth.length < 16 || auth.length > 40) {
    return { valido: false, error: "Clave auth inválida (DA-017)" };
  }

  return { valido: true, datos: { endpoint: endpoint as string, p256dh, auth } };
}
