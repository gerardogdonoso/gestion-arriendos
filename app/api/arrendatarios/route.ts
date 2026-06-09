// API: GET /api/arrendatarios — lista arrendatarios
// API: POST /api/arrendatarios — crea nuevo arrendatario
// BRD: PR-001, RN-001, CB-007 | SPEC §4.2 §4.3

import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { validarHabitacionDisponible } from "@/lib/validaciones/pagos";
import { validarRut } from "@/lib/negocio/rut";
import { LIMITES } from "@/lib/validaciones/limites";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const estado = searchParams.get("estado") ?? "activo";

    const where =
      estado === "all" ? {} : { estado: estado === "baja" ? "baja" : "activo" };

    const arrendatarios = await prisma.arrendatario.findMany({
      where,
      orderBy: { fechaPagoVig: "asc" },
      select: {
        id: true,
        nombre: true,
        telefono: true,
        habitacion: true,
        fechaPagoVig: true,
        monto: true,
        estado: true,
      },
    });

    return NextResponse.json({ data: arrendatarios });
  } catch (error) {
    console.error("[GET /api/arrendatarios]", error);
    return NextResponse.json(
      { error: "Error al obtener arrendatarios" },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const {
      nombre,
      tipoIdentificacion,
      identificacion,
      direccion,
      telefono,
      nombreEmergencia,
      telefonoEmergencia,
      piso,
      habitacion,
      fechaEntrada,
      fechaPagoOrig,
      monto,
      primerPagoMonto, // opcional — si > 0, se registra como primer Pago
    } = body;

    // Validaciones básicas
    if (!nombre || !telefono || !piso || !habitacion || !fechaEntrada || !fechaPagoOrig || !monto) {
      return NextResponse.json(
        { error: "Todos los campos son requeridos" },
        { status: 400 }
      );
    }
    if (!tipoIdentificacion) {
      return NextResponse.json(
        { error: "Tipo de identificación es requerido" },
        { status: 400 }
      );
    }
    // Identificación obligatoria solo para RUT chileno
    if (tipoIdentificacion === "rut" && !identificacion) {
      return NextResponse.json(
        { error: "El RUT es obligatorio para arrendatarios chilenos" },
        { status: 400 }
      );
    }
    if (tipoIdentificacion === "rut" && !validarRut(identificacion)) {
      return NextResponse.json({ error: "RUT inválido" }, { status: 400 });
    }
    // Dirección obligatoria solo para RUT chileno
    if (tipoIdentificacion === "rut" && (!direccion || !direccion.trim())) {
      return NextResponse.json(
        { error: "La dirección es obligatoria para arrendatarios con RUT chileno" },
        { status: 400 }
      );
    }

    // Bounds checking — defensa en profundidad
    if (typeof nombre !== "string" || nombre.length < LIMITES.NOMBRE_MIN || nombre.length > LIMITES.NOMBRE_MAX) {
      return NextResponse.json({ error: "Nombre inválido (2 a 100 caracteres)" }, { status: 400 });
    }
    if (typeof telefono !== "string" || !/^\d+$/.test(telefono) ||
        telefono.length < LIMITES.TELEFONO_MIN || telefono.length > LIMITES.TELEFONO_MAX) {
      return NextResponse.json({ error: "Teléfono inválido (8 a 15 dígitos)" }, { status: 400 });
    }
    if (identificacion && String(identificacion).length > LIMITES.IDENTIFICACION_MAX) {
      return NextResponse.json({ error: "Identificación demasiado larga" }, { status: 400 });
    }
    if (direccion && String(direccion).length > LIMITES.DIRECCION_MAX) {
      return NextResponse.json({ error: "Dirección demasiado larga" }, { status: 400 });
    }
    if (nombreEmergencia && String(nombreEmergencia).length > LIMITES.NOMBRE_MAX) {
      return NextResponse.json({ error: "Nombre de contacto de emergencia demasiado largo" }, { status: 400 });
    }
    if (telefonoEmergencia && (!/^\d+$/.test(String(telefonoEmergencia)) ||
        String(telefonoEmergencia).length > LIMITES.TELEFONO_MAX)) {
      return NextResponse.json({ error: "Teléfono de emergencia inválido" }, { status: 400 });
    }
    const montoNum = Number(monto);
    if (montoNum < LIMITES.MONTO_MIN || montoNum > LIMITES.MONTO_MAX) {
      return NextResponse.json({ error: "Monto fuera de rango permitido" }, { status: 400 });
    }
    const diaPagoNum = Number(fechaPagoOrig);
    if (diaPagoNum < LIMITES.DIA_PAGO_MIN || diaPagoNum > LIMITES.DIA_PAGO_MAX) {
      return NextResponse.json({ error: "Día de pago inválido (1 a 31)" }, { status: 400 });
    }
    const diaEntrada = new Date(fechaEntrada + "T12:00:00").getDate();
    if (fechaPagoOrig !== diaEntrada) {
      return NextResponse.json(
        { error: "El día de pago debe coincidir con el día de la fecha de entrada" },
        { status: 400 }
      );
    }
    if (monto <= 0) {
      return NextResponse.json(
        { error: "El monto debe ser mayor a 0" },
        { status: 400 }
      );
    }
    if (primerPagoMonto !== null && primerPagoMonto !== undefined && primerPagoMonto < 0) {
      return NextResponse.json(
        { error: "El primer pago no puede ser negativo" },
        { status: 400 }
      );
    }

    // RN-001 / CB-007: verificar habitación disponible
    const ocupadas = await prisma.arrendatario.findMany({
      where: { estado: "activo" },
      select: { piso: true, habitacion: true },
    });
    const validacion = validarHabitacionDisponible(Number(piso), habitacion, ocupadas);

    if (!validacion.valido) {
      return NextResponse.json({ error: validacion.error }, { status: 409 });
    }

    const fechaEntradaDate = new Date(fechaEntrada + "T12:00:00.000Z");

    // Transacción atómica: crear Arrendatario + opcional Pago inicial
    const nuevo = await prisma.$transaction(async (tx) => {
      const arrendatario = await tx.arrendatario.create({
        data: {
          nombre: nombre.trim(),
          tipoIdentificacion: tipoIdentificacion.trim(),
          identificacion: identificacion ? identificacion.trim() : null,
          direccion: direccion ? direccion.trim() : null,
          telefono: telefono.trim(),
          nombreEmergencia: nombreEmergencia ? String(nombreEmergencia).trim() : null,
          telefonoEmergencia: telefonoEmergencia ? String(telefonoEmergencia).trim() : null,
          piso: Number(piso),
          habitacion: Number(habitacion),
          fechaEntrada: fechaEntradaDate,
          fechaPagoOrig: Number(fechaPagoOrig),
          fechaPagoVig: Number(fechaPagoOrig),
          monto: Number(monto),
          estado: "activo",
        },
      });

      // Si hay primer pago, registrar como abono y confirmar el mes de entrada
      if (primerPagoMonto && primerPagoMonto > 0) {
        await tx.abono.create({
          data: {
            arrendatarioId: arrendatario.id,
            monto: Number(primerPagoMonto),
            fechaAbono: fechaEntradaDate,
          },
        });
        await tx.pagoMensual.upsert({
          where: {
            arrendatarioId_mes_anio: {
              arrendatarioId: arrendatario.id,
              mes: fechaEntradaDate.getMonth() + 1,
              anio: fechaEntradaDate.getFullYear(),
            },
          },
          create: {
            arrendatarioId: arrendatario.id,
            mes: fechaEntradaDate.getMonth() + 1,
            anio: fechaEntradaDate.getFullYear(),
            monto: Number(primerPagoMonto),
            confirmadoEn: fechaEntradaDate,
          },
          update: {},
        });
      }

      // Backfill automático: si fechaEntrada está en un mes anterior al actual,
      // confirmar pagos mensuales para todos los meses intermedios.
      const hoy = new Date();
      const entryYear = fechaEntradaDate.getFullYear();
      const entryMonth = fechaEntradaDate.getMonth() + 1;
      const currentYear = hoy.getFullYear();
      const currentMonth = hoy.getMonth() + 1;

      let bfYear = entryYear;
      let bfMonth = entryMonth + 1;
      if (bfMonth > 12) { bfMonth = 1; bfYear++; }

      const incluirMesActual = hoy.getDate() >= Number(fechaPagoOrig);

      while (
        bfYear < currentYear ||
        (bfYear === currentYear && bfMonth < currentMonth) ||
        (incluirMesActual && bfYear === currentYear && bfMonth === currentMonth)
      ) {
        const bfFecha = new Date(bfYear, bfMonth - 1, arrendatario.fechaPagoOrig);
        await tx.pagoMensual.upsert({
          where: {
            arrendatarioId_mes_anio: {
              arrendatarioId: arrendatario.id,
              mes: bfMonth,
              anio: bfYear,
            },
          },
          create: {
            arrendatarioId: arrendatario.id,
            mes: bfMonth,
            anio: bfYear,
            monto: arrendatario.monto,
            confirmadoEn: bfFecha,
          },
          update: {},
        });
        bfMonth++;
        if (bfMonth > 12) { bfMonth = 1; bfYear++; }
      }

      return arrendatario;
    });

    return NextResponse.json({ data: { id: nuevo.id } }, { status: 201 });
  } catch (error) {
    console.error("[POST /api/arrendatarios]", error);
    return NextResponse.json(
      { error: "Error al crear arrendatario" },
      { status: 500 }
    );
  }
}
