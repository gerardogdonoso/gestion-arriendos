// API: POST /api/push/prueba — aviso de prueba, con espera para poder cerrar la app
// BRD: AL-009, PR-010 | SPEC §4.14
//
// Responde AL INSTANTE y envía el aviso unos segundos después (`after`). Así el administrador
// puede tocar "Probar", cerrar la app o bloquear el teléfono, y comprobar que el aviso llega
// igual —que es lo que importa cuando venza un plazo de verdad—.

import { after, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { errorDeEndpoint } from "@/lib/validaciones/push";
import { enviarPush, vapidConfigurado } from "@/lib/push/enviar";

export const maxDuration = 30;

const ESPERA_SEGUNDOS = 12;

export async function POST(request: Request) {
  try {
    if (!vapidConfigurado()) {
      return NextResponse.json(
        { error: "Los avisos todavía no están configurados en el servidor" },
        { status: 503 }
      );
    }

    // Si viene la dirección de este dispositivo, la prueba va solo a él; si no, a todos.
    const cuerpo = (await request.json().catch(() => null)) as { endpoint?: unknown } | null;
    let endpoint: string | undefined;
    if (cuerpo?.endpoint !== undefined) {
      const motivo = errorDeEndpoint(cuerpo.endpoint);
      if (motivo) return NextResponse.json({ error: motivo }, { status: 400 });
      endpoint = cuerpo.endpoint as string;
    }

    const suscripciones = await prisma.pushSuscripcion.findMany({
      where: endpoint ? { endpoint } : undefined,
      select: { endpoint: true, p256dh: true, auth: true },
    });
    if (suscripciones.length === 0) {
      return NextResponse.json(
        { error: "Este dispositivo no está registrado. Activa los avisos primero." },
        { status: 404 }
      );
    }

    after(async () => {
      await new Promise((resolver) => setTimeout(resolver, ESPERA_SEGUNDOS * 1000));
      for (const sub of suscripciones) {
        const r = await enviarPush(sub, {
          titulo: "Aviso de prueba",
          cuerpo: "Así te avisaremos cuando venza un plazo de pago.",
          url: "/avisos",
          tag: "prueba",
        });
        if (r.estado === "expirada") {
          await prisma.pushSuscripcion.deleteMany({ where: { endpoint: sub.endpoint } });
        } else if (r.estado === "error") {
          console.error("[POST /api/push/prueba] envío falló:", r.codigo ?? "sin código", r.detalle);
        }
      }
    });

    return NextResponse.json({ data: { segundos: ESPERA_SEGUNDOS, dispositivos: suscripciones.length } });
  } catch (error) {
    console.error("[POST /api/push/prueba]", error);
    return NextResponse.json({ error: "No se pudo programar el aviso de prueba" }, { status: 500 });
  }
}
