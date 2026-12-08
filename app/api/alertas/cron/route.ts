// Cron diario de alertas WhatsApp
// BRD: AL-005, PR-005, RN-009, RN-014, CA-001, CA-004, CB-003 | SPEC §4.11

import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { obtenerFechaPagoVigente } from "@/lib/negocio/prorroga";
import {
  enviarAlertaWhatsApp,
  generarMensajeAlerta,
  generarMensajeAdmin,
} from "@/lib/alertas/whatsapp";

// Verifica si el cron viene de Vercel (header authorization con CRON_SECRET).
// CRON_SECRET es OBLIGATORIO — si falta, el endpoint queda cerrado para evitar
// que cualquier visitante público dispare el envío de alertas WhatsApp.
function isAuthorized(request: Request): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) {
    console.error("[cron] CRON_SECRET no configurado — endpoint cerrado");
    return false;
  }
  const authHeader = request.headers.get("authorization");
  return authHeader === `Bearer ${secret}`;
}

export async function GET(request: Request) {
  if (!isAuthorized(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const adminPhone = process.env.ADMIN_PHONE;
  if (!adminPhone) {
    console.error("[cron] ADMIN_PHONE no configurado en variables de entorno");
    return NextResponse.json({ error: "Configuration error" }, { status: 500 });
  }

  const resultado = {
    fecha: new Date().toISOString(),
    alertasCobroEnviadas: 0,
    alertasFinMesEnviadas: 0,
    errores: [] as string[],
  };

  try {
    const hoy = new Date();
    const manana = new Date(hoy);
    manana.setDate(hoy.getDate() + 1);
    const diaManana = manana.getDate();
    const mesManana = manana.getMonth() + 1;
    const anioManana = manana.getFullYear();

    // 1. Obtener todos los arrendatarios activos con prórrogas
    const arrendatarios = await prisma.arrendatario.findMany({
      where: { estado: "activo" },
      include: {
        prorrogas: {
          where: {
            anuladaEn: null, // RN-023: una prórroga anulada no cuenta
            OR: [
              { tipo: "permanente" },
              { tipo: "temporal", mes: mesManana, anio: anioManana },
            ],
          },
          orderBy: { createdAt: "desc" },
          take: 1,
        },
      },
    });

    // 2. Filtrar los que tienen fecha de pago vigente = mañana
    // RN-009: alerta 1 día antes de fecha de pago vigente
    for (const arr of arrendatarios) {
      const prorrogaActiva = arr.prorrogas[0] ?? null;
      const fechaPagoVig = obtenerFechaPagoVigente(
        arr.fechaPagoVig,
        prorrogaActiva
          ? {
              tipo: prorrogaActiva.tipo as "temporal" | "permanente",
              nuevaFechaPago: prorrogaActiva.nuevaFechaPago,
              mes: prorrogaActiva.mes ?? undefined,
              anio: prorrogaActiva.anio ?? undefined,
            }
          : null,
        mesManana,
        anioManana
      );

      if (fechaPagoVig !== diaManana) continue;

      // RN-014: enviar por separado al arrendatario y al admin
      const msgArrendatario = generarMensajeAlerta(
        arr.nombre,
        arr.habitacion,
        arr.monto,
        fechaPagoVig
      );
      const msgAdmin = generarMensajeAdmin(
        arr.nombre,
        arr.habitacion,
        arr.monto,
        arr.telefono
      );

      const resArr = await enviarAlertaWhatsApp(arr.telefono, msgArrendatario);
      if (resArr.success) {
        resultado.alertasCobroEnviadas++;
      } else {
        resultado.errores.push(`Arrendatario ${arr.id}: ${resArr.error}`);
      }

      const resAdmin = await enviarAlertaWhatsApp(adminPhone, msgAdmin);
      if (resAdmin.success) {
        resultado.alertasCobroEnviadas++;
      } else {
        resultado.errores.push(`Admin para arr ${arr.id}: ${resAdmin.error}`);
      }
    }

    // 3. Si hoy es último día del mes → alerta de fin de mes sin pago (CB-003, CA-004)
    const ultimoDiaMes = new Date(
      hoy.getFullYear(),
      hoy.getMonth() + 1,
      0
    ).getDate();

    if (hoy.getDate() === ultimoDiaMes) {
      const mesActual = hoy.getMonth() + 1;
      const anioActual = hoy.getFullYear();

      // Arrendatarios activos sin pago confirmado del mes actual
      const todosActivos = await prisma.arrendatario.findMany({
        where: { estado: "activo" },
        include: {
          pagosMensuales: { where: { mes: mesActual, anio: anioActual } },
          prorrogas: {
            where: { tipo: "temporal", mes: mesActual, anio: anioActual, anuladaEn: null }, // RN-023
          },
        },
      });

      for (const arr of todosActivos) {
        const mesConfirmado = arr.pagosMensuales.length > 0;
        const tieneProrroga = arr.prorrogas.length > 0;

        if (!mesConfirmado && !tieneProrroga) {
          const msg = `⚠️ FIN DE MES: ${arr.nombre} (Hab. ${arr.habitacion}) cierra el mes sin pago ni prórroga registrada. Monto pendiente: $${arr.monto.toLocaleString("es-CL")}.`;
          const res = await enviarAlertaWhatsApp(adminPhone, msg);
          if (res.success) {
            resultado.alertasFinMesEnviadas++;
          } else {
            resultado.errores.push(`Fin mes arr ${arr.id}: ${res.error}`);
          }
        }
      }
    }

    return NextResponse.json({ data: resultado });
  } catch (error) {
    console.error("[GET /api/alertas/cron]", error);
    return NextResponse.json(
      {
        error: "Error ejecutando cron",
        detalle: String(error),
        ...resultado,
      },
      { status: 500 }
    );
  }
}
