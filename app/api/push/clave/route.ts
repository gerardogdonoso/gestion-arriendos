// API: GET /api/push/clave — clave pública para que el teléfono se suscriba a los avisos
// BRD: AL-009, PR-010 | SPEC §4.12
// La clave pública NO es secreta (es la "cara visible" del par VAPID); la privada nunca sale del servidor.

import { NextResponse } from "next/server";
import { clavePublicaVapid, vapidConfigurado } from "@/lib/push/enviar";

export const dynamic = "force-dynamic";

export async function GET() {
  if (!vapidConfigurado()) {
    return NextResponse.json(
      { error: "Los avisos todavía no están configurados en el servidor" },
      { status: 503 }
    );
  }
  return NextResponse.json({ data: { clavePublica: clavePublicaVapid() } });
}
