// Cron diario de avisos push: "venció el plazo de pago" y "se comprometió a pagar"
// BRD: AL-009, AL-010, PR-009, PR-011, RN-019, RN-020, RN-021, RN-022, CE-006, CA-007, CA-009 | SPEC §4.15 y §6b
//
// Independiente del cron de WhatsApp (/api/alertas/cron): no necesita WHATSAPP_* ni ADMIN_PHONE.
// Ruta pública para el middleware (no hay cookie de admin): se protege con CRON_SECRET.

import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { esCronAutorizado } from "@/lib/auth-cron";
import { compromisosDePagoRecientes, plazosVencidosRecientes, ventanaDeCompromisos } from "@/lib/negocio/avisos";
import { enviarAvisosDeCompromiso, enviarAvisosDeVencimiento } from "@/lib/push/cron";
import { enviarPush, vapidConfigurado } from "@/lib/push/enviar";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Un P2002 de Prisma es "ya existe": el candado de la restricción única (otra corrida se adelantó). */
function esDuplicado(e: unknown): boolean {
  return e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002";
}

/**
 * Avisos "se comprometió a pagar" (AL-010): prórrogas temporales cuya fecha llegó sin pago.
 * Lee los dispositivos otra vez porque el reparto de vencimientos pudo borrar alguno caducado (CB-009).
 */
async function avisarCompromisos(hoy: Date) {
  const suscripciones = await prisma.pushSuscripcion.findMany({
    select: { endpoint: true, p256dh: true, auth: true },
  });

  // Filtro grueso por fecha (el exacto, en hora de Chile, lo hace compromisosDePagoRecientes). La
  // prórroga se guarda a mediodía, así que el día calendario es el mismo en UTC y en Chile.
  const { desde, hasta } = ventanaDeCompromisos(hoy);

  const arrendatarios = await prisma.arrendatario.findMany({
    where: {
      estado: "activo",
      prorrogas: { some: { tipo: "temporal", nuevaFechaPago: { gte: desde, lt: hasta } } },
    },
    select: {
      id: true,
      nombre: true,
      piso: true,
      habitacion: true,
      estado: true,
      pagosMensuales: { select: { mes: true, anio: true } },
      // TODAS sus prórrogas (sin filtro): una posterior puede haber reemplazado a la que vence hoy.
      // `anuladaEn`: una anulada no avisa ni reemplaza a otra (RN-023); lo decide compromisosDePagoRecientes.
      prorrogas: { select: { id: true, tipo: true, nuevaFechaPago: true, createdAt: true, anuladaEn: true } },
    },
  });
  const yaAvisados = await prisma.avisoCompromiso.findMany({ select: { prorrogaId: true } });

  const compromisos = compromisosDePagoRecientes(arrendatarios, hoy, yaAvisados);

  return enviarAvisosDeCompromiso(compromisos, {
    suscripciones,
    // La restricción única (prorrogaId) hace de candado: si otra corrida ya reservó el aviso,
    // Prisma responde P2002 y no se envía dos veces (RN-022).
    reservar: async ({ prorrogaId }) => {
      try {
        await prisma.avisoCompromiso.create({ data: { prorrogaId } });
        return true;
      } catch (e) {
        if (esDuplicado(e)) return false;
        throw e;
      }
    },
    liberar: async ({ prorrogaId }) => {
      await prisma.avisoCompromiso.deleteMany({ where: { prorrogaId } });
    },
    eliminarSuscripcion: async (endpoint) => {
      await prisma.pushSuscripcion.deleteMany({ where: { endpoint } });
    },
    enviar: enviarPush,
  });
}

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
      return NextResponse.json({
        data: { fecha: hoy.toISOString(), dispositivos: 0, plazos: 0, compromisos: { detectados: 0 } },
      });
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
          if (esDuplicado(e)) return false;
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

    // Compromisos de pago (AL-010). Va DESPUÉS del aviso de vencimiento: si esta parte falla, el
    // aviso que ya existía salió igual (y es idempotente, así que reintentar es seguro).
    let compromisos;
    try {
      compromisos = await avisarCompromisos(hoy);
    } catch (error) {
      console.error("[push-cron] avisos de compromiso:", error);
      return NextResponse.json(
        {
          error: "Error en los avisos de compromiso de pago",
          data: { fecha: hoy.toISOString(), dispositivos: suscripciones.length, ...resumen },
        },
        { status: 500 }
      );
    }
    if (compromisos.errores.length > 0) {
      console.error("[push-cron] errores de envío (compromisos):", compromisos.errores);
    }

    return NextResponse.json({
      data: { fecha: hoy.toISOString(), dispositivos: suscripciones.length, ...resumen, compromisos },
    });
  } catch (error) {
    console.error("[GET /api/push/cron]", error);
    return NextResponse.json({ error: "Error ejecutando el cron de avisos" }, { status: 500 });
  }
}
