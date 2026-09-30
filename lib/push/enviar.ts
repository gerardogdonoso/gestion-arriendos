// Envío de un aviso push a un dispositivo (Web Push + VAPID).
// BRD: AL-009, RN-021, CB-009 | SPEC §5.8
//
// Web Push es el estándar del navegador: el aviso viaja cifrado por el servicio de
// notificaciones de Apple (iPhone) o Google, y lo muestra el service worker del teléfono
// (`public/sw.js`). No hace falta cuenta de desarrollador de Apple.

import webpush from "web-push";
import type { AvisoPayload } from "@/lib/negocio/avisos";

/** Dispositivo registrado (tabla PushSuscripcion, DA-017). */
export type SuscripcionPush = { endpoint: string; p256dh: string; auth: string };

export type ResultadoEnvio =
  | { estado: "aceptada" } // el servicio de Apple/Google lo recibió y lo entregará al teléfono
  | { estado: "expirada"; codigo: number } // el dispositivo ya no existe (CB-009): hay que borrarlo
  | { estado: "error"; codigo?: number; detalle: string }; // falla transitoria o de configuración

/** Si el teléfono está apagado, el servicio de Apple/Google guarda el aviso hasta 12 horas. */
const TTL_SEGUNDOS = 12 * 60 * 60;

/**
 * Dirección de contacto que exige VAPID (una URL https o un mailto:). Por defecto usa el
 * dominio de producción de Vercel; así no hace falta poner ningún correo personal.
 */
function subjectVapid(): string | undefined {
  const explicito = process.env.VAPID_SUBJECT?.trim();
  if (explicito) return explicito;
  const dominio = process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim();
  return dominio ? `https://${dominio}` : undefined;
}

export function vapidConfigurado(): boolean {
  return Boolean(
    process.env.VAPID_PUBLIC_KEY?.trim() && process.env.VAPID_PRIVATE_KEY?.trim() && subjectVapid()
  );
}

/** Clave pública que el teléfono necesita para suscribirse. No es secreta. */
export function clavePublicaVapid(): string | undefined {
  return process.env.VAPID_PUBLIC_KEY?.trim() || undefined;
}

function configurarVapid(): void {
  const publica = process.env.VAPID_PUBLIC_KEY?.trim();
  const privada = process.env.VAPID_PRIVATE_KEY?.trim();
  const subject = subjectVapid();
  if (!publica || !privada || !subject) {
    throw new Error("Faltan las claves de avisos (VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY o VAPID_SUBJECT)");
  }
  webpush.setVapidDetails(subject, publica, privada);
}

/** Texto de error apto para logs: nunca incluye claves ni la dirección del dispositivo. */
function detalleSeguro(e: unknown): string {
  const mensaje = e instanceof Error ? e.message : String(e);
  const cuerpo = (e as { body?: unknown }).body;
  const respuesta = typeof cuerpo === "string" && cuerpo ? ` — ${cuerpo.slice(0, 200)}` : "";
  return `${mensaje}${respuesta}`;
}

/**
 * Envía un aviso a un dispositivo. Nunca lanza: devuelve el resultado para que quien llama
 * decida (borrar el dispositivo si expiró, reintentar mañana si falló).
 */
export async function enviarPush(sub: SuscripcionPush, aviso: AvisoPayload): Promise<ResultadoEnvio> {
  try {
    configurarVapid();
    await webpush.sendNotification(
      { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
      JSON.stringify(aviso),
      { TTL: TTL_SEGUNDOS, urgency: "high" }
    );
    return { estado: "aceptada" };
  } catch (e) {
    const codigo = (e as { statusCode?: number }).statusCode;
    if (codigo === 404 || codigo === 410) return { estado: "expirada", codigo };
    return { estado: "error", codigo, detalle: detalleSeguro(e) };
  }
}
