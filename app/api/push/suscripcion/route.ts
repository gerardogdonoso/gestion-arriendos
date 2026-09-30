// API: POST / DELETE /api/push/suscripcion — registrar o quitar un dispositivo para avisos
// BRD: AL-009, PR-010, DA-017 | SPEC §4.13
// Protegido por el login del administrador (middleware). Registrar es idempotente: el mismo
// dispositivo (misma dirección) se actualiza en vez de duplicarse.

import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { errorDeEndpoint, validarSuscripcion } from "@/lib/validaciones/push";

export async function POST(request: Request) {
  try {
    const cuerpo = await request.json().catch(() => null);
    const validacion = validarSuscripcion(cuerpo);
    if (!validacion.valido) {
      return NextResponse.json({ error: validacion.error }, { status: 400 });
    }

    const { endpoint, p256dh, auth } = validacion.datos;
    const userAgent = request.headers.get("user-agent")?.slice(0, 300) ?? null;

    await prisma.pushSuscripcion.upsert({
      where: { endpoint },
      create: { endpoint, p256dh, auth, userAgent },
      update: { p256dh, auth, userAgent },
    });

    return NextResponse.json({ data: { registrado: true } }, { status: 201 });
  } catch (error) {
    console.error("[POST /api/push/suscripcion]", error);
    return NextResponse.json({ error: "No se pudo registrar el dispositivo" }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  try {
    const cuerpo = (await request.json().catch(() => null)) as { endpoint?: unknown } | null;
    const endpoint = cuerpo?.endpoint;
    const motivo = errorDeEndpoint(endpoint);
    if (motivo) {
      return NextResponse.json({ error: motivo }, { status: 400 });
    }

    // deleteMany: quitar un dispositivo que ya no está registrado no es un error.
    await prisma.pushSuscripcion.deleteMany({ where: { endpoint: endpoint as string } });

    return NextResponse.json({ data: { eliminado: true } });
  } catch (error) {
    console.error("[DELETE /api/push/suscripcion]", error);
    return NextResponse.json({ error: "No se pudo quitar el dispositivo" }, { status: 500 });
  }
}
