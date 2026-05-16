// API: arrendatarios
// GET: lista todos los arrendatarios activos
// POST: crea nuevo arrendatario (PR-001)

import { NextResponse } from "next/server";

export async function GET() {
  // TODO: implementar con Prisma
  return NextResponse.json({ arrendatarios: [] });
}

export async function POST(request: Request) {
  // TODO: implementar con Prisma
  // Validar: RN-001 (habitación disponible), CB-007
  return NextResponse.json({ message: "POST arrendatarios — pendiente" });
}
