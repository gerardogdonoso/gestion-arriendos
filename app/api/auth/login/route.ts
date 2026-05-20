// POST /api/auth/login — valida password y emite cookie de sesión

import { NextResponse } from "next/server";
import { signSession, timingSafeEqualStr, COOKIE_NAME, COOKIE_MAX_AGE_SEC } from "@/lib/auth";

export async function POST(request: Request) {
  try {
    const { password } = await request.json().catch(() => ({}));
    const expected = process.env.ADMIN_PASSWORD;

    if (!expected) {
      console.error("[auth/login] ADMIN_PASSWORD no configurado");
      return NextResponse.json({ error: "Configuration error" }, { status: 500 });
    }

    if (typeof password !== "string" || !timingSafeEqualStr(password, expected)) {
      // Mensaje genérico para no revelar si el password fue casi correcto
      return NextResponse.json({ error: "Credenciales inválidas" }, { status: 401 });
    }

    const token = await signSession();
    const res = NextResponse.json({ ok: true });
    res.cookies.set(COOKIE_NAME, token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: COOKIE_MAX_AGE_SEC,
    });
    return res;
  } catch (error) {
    console.error("[auth/login]", error);
    return NextResponse.json({ error: "Error al iniciar sesión" }, { status: 500 });
  }
}
