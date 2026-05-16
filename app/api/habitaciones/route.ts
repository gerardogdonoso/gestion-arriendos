// API: habitaciones
// GET: estado de las 20 habitaciones para la vista general (PR-007, CE-001)

import { NextResponse } from "next/server";

export async function GET() {
  // TODO: implementar con Prisma
  // Retorna array de 20 habitaciones con estado semáforo (DA-010)
  return NextResponse.json({ habitaciones: [] });
}
