// Cron diario de alertas — AL-005, RN-009
// Se llama una vez al día para enviar alertas de cobro del día siguiente
// RN-014: alertas enviadas por separado a cada arrendatario

import { NextResponse } from "next/server";

export async function GET() {
  // TODO: implementar lógica de cron
  // 1. Obtener todos los arrendatarios activos
  // 2. Para cada uno, calcular la fecha de pago vigente (con prórroga si aplica)
  // 3. Si la fecha de pago es mañana → enviar alerta al arrendatario y al admin
  // 4. RN-014: enviar por separado, nunca agrupar
  return NextResponse.json({ message: "Cron de alertas — pendiente de implementación" });
}
