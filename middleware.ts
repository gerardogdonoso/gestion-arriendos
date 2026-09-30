// Middleware de autenticación: protege todo excepto rutas públicas.
// Rutas públicas: /login, /api/auth/login, /api/alertas/cron y /api/push/cron
// (los dos crons tienen su propia auth con CRON_SECRET).

import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { verifySession, COOKIE_NAME } from "@/lib/auth";

const RUTAS_PUBLICAS = ["/login", "/api/auth/login", "/api/alertas/cron", "/api/push/cron"];

function esRutaPublica(pathname: string): boolean {
  return RUTAS_PUBLICAS.some((p) => pathname === p || pathname.startsWith(p + "/"));
}

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;

  if (esRutaPublica(pathname)) return NextResponse.next();

  const token = req.cookies.get(COOKIE_NAME)?.value;
  const session = await verifySession(token);

  if (!session) {
    if (pathname.startsWith("/api/")) {
      return NextResponse.json({ error: "No autorizado" }, { status: 401 });
    }
    const url = req.nextUrl.clone();
    url.pathname = "/login";
    url.searchParams.set("next", pathname);
    return NextResponse.redirect(url);
  }

  return NextResponse.next();
}

// Excluye assets estáticos del middleware. sw.js (service worker de los avisos) debe
// poder descargarse siempre, aunque la sesión haya vencido: no contiene datos.
export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|icon-192.png|icon-512.png|manifest.json|sw.js).*)",
  ],
};
