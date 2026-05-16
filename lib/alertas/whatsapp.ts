// Integración WhatsApp Meta API — AL-005
// Fuente de verdad: docs/BRD.md §2 (AL-005), §5 (RN-009, RN-014)

/**
 * Envía un mensaje de alerta de cobro vía WhatsApp Meta API.
 * RN-014: Las alertas se envían por separado a cada arrendatario.
 * RN-009: Se envía 1 día antes de la fecha de pago vigente.
 *
 * @param telefono - Número de teléfono del destinatario (formato: 56912345678)
 * @param mensaje - Texto del mensaje a enviar
 */
export async function enviarAlertaWhatsApp(
  telefono: string,
  mensaje: string
): Promise<{ success: boolean; error?: string }> {
  const token = process.env.WHATSAPP_TOKEN;
  const phoneId = process.env.WHATSAPP_PHONE_ID;

  if (!token || !phoneId) {
    return { success: false, error: "Variables de entorno WhatsApp no configuradas" };
  }

  try {
    const response = await fetch(
      `https://graph.facebook.com/v18.0/${phoneId}/messages`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          messaging_product: "whatsapp",
          to: telefono,
          type: "text",
          text: { body: mensaje },
        }),
      }
    );

    if (!response.ok) {
      const error = await response.json();
      return { success: false, error: JSON.stringify(error) };
    }

    return { success: true };
  } catch (error) {
    return { success: false, error: String(error) };
  }
}

/**
 * Genera el texto del mensaje de alerta de cobro.
 * CA-001: El arrendatario recibe recordatorio de pago.
 */
export function generarMensajeAlerta(
  nombreArrendatario: string,
  habitacion: number,
  monto: number,
  fechaPago: number
): string {
  return `Hola ${nombreArrendatario}, te recordamos que mañana (día ${fechaPago}) corresponde el pago de arriendo de la habitación ${habitacion} por $${monto.toLocaleString("es-CL")}. ¡Gracias!`;
}

/**
 * Genera el texto del mensaje de alerta para el administrador.
 * CE-002: El administrador recibe alerta sin acción manual.
 */
export function generarMensajeAdmin(
  nombreArrendatario: string,
  habitacion: number,
  monto: number,
  telefono: string
): string {
  return `📋 Cobro mañana: ${nombreArrendatario} (Hab. ${habitacion}) — $${monto.toLocaleString("es-CL")} | ${telefono}`;
}
