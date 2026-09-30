// Autorización de los endpoints que ejecuta Vercel Cron.
// Vercel envía `Authorization: Bearer <CRON_SECRET>` cuando existe la variable CRON_SECRET.
// Si falta, el endpoint queda CERRADO (nadie puede dispararlo desde afuera).
// Solo para rutas Node (usa node:crypto); el middleware no la importa.

import { timingSafeEqual } from "node:crypto";

export function esCronAutorizado(request: Request): boolean {
  const secreto = process.env.CRON_SECRET;
  if (!secreto) {
    console.error("[cron] CRON_SECRET no configurado — endpoint cerrado");
    return false;
  }
  const recibido = Buffer.from(request.headers.get("authorization") ?? "");
  const esperado = Buffer.from(`Bearer ${secreto}`);
  return recibido.length === esperado.length && timingSafeEqual(recibido, esperado);
}
