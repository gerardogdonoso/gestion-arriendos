// Cron diario de avisos push: "venció el plazo de pago"
// BRD: AL-009, PR-009, RN-019, RN-020, RN-021, CE-006, CA-007 | SPEC §4.15 y §6b
//
// Independiente del cron de WhatsApp (/api/alertas/cron): no necesita WHATSAPP_* ni ADMIN_PHONE.
// Ruta pública para el middleware (no hay cookie de admin): se protege con CRON_SECRET.

import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { esCronAutorizado } from "@/lib/auth-cron";
import { plazosVencidosRecientes } from "@/lib/negocio/avisos";
import { enviarAvisosDeVencimiento } from "@/lib/push/cron";
import { enviarPush, vapidConfigurado } from "@/lib/push/enviar";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(request: Request) {
  if (!esCronAutorizado(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!vapidConfigurado()) {
    console.error("[push-cron] faltan VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY (o el contacto VAPID)");
    return NextResponse.json({ error: "Configuration error" }, { status: 500 });
  }

  try {
    const hoy = new Date();

    // Sin dispositivos registrados no hay a quién avisar (CB-010): no se toca nada más.
    const suscripciones = await prisma.pushSuscripcion.findMany({
      select: { endpoint: true, p256dh: true, auth: true },
    });
    if (suscripciones.length === 0) {
      return NextResponse.json({ data: { fecha: hoy.toISOString(), dispositivos: 0, plazos: 0 } });
    }

    // Mismos datos que usa la grilla para pintar el color (HabitacionGrid).
    const arrendatarios = await prisma.arrendatario.findMany({
      where: { estado: "activo" },
      select: {
        id: true,
        nombre: true,
        piso: true,
        habitacion: true,
        estado: true,
        fechaEntrada: true,
        fechaPagoVig: true,
        pagosMensuales: { select: { mes: true, anio: true } },
      },
    });
    const yaAvisados = await prisma.avisoVencimiento.findMany({
      select: { arrendatarioId: true, mes: true, anio: true },
    });

    const plazos = plazosVencidosRecientes(arrendatarios, hoy, yaAvisados);

    const resumen = await enviarAvisosDeVencimiento(plazos, {
      suscripciones,
      // La restricción única (arrendatario, mes, año) hace de candado: si otra corrida ya
      // reservó el plazo, Prisma responde P2002 y no se envía dos veces (RN-019).
      reservar: async (clave) => {
        try {
          await prisma.avisoVencimiento.create({ data: clave });
          return true;
        } catch (e) {
          if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") return false;
          throw e;
        }
      },
      liberar: async (clave) => {
        await prisma.avisoVencimiento.deleteMany({ where: clave });
      },
      eliminarSuscripcion: async (endpoint) => {
        await prisma.pushSuscripcion.deleteMany({ where: { endpoint } });
      },
      enviar: enviarPush,
    });

    if (resumen.errores.length > 0) {
      console.error("[push-cron] errores de envío:", resumen.errores);
    }

    return NextResponse.json({
      data: { fecha: hoy.toISOString(), dispositivos: suscripciones.length, ...resumen },
    });
  } catch (error) {
    console.error("[GET /api/push/cron]", error);
    return NextResponse.json({ error: "Error ejecutando el cron de avisos" }, { status: 500 });
  }
}
