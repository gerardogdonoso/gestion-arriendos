// API: GET /api/recaudacion — resumen anual + desglose mensual
// BRD: PR-006, DA-014, DA-015, DA-016, CE-004, CA-006 | SPEC §4.9

import { NextResponse } from "next/server";
import { calcularRecaudacion } from "@/lib/negocio/recaudacion";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const anioParam = searchParams.get("anio");
    const anio = anioParam ? Number(anioParam) : new Date().getFullYear();

    const data = await calcularRecaudacion(anio);

    return NextResponse.json({ data });
  } catch (error) {
    console.error("[GET /api/recaudacion]", error);
    return NextResponse.json(
      { error: "Error al obtener recaudación" },
      { status: 500 }
    );
  }
}
