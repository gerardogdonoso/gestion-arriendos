// API: GET /api/arrendatarios — lista arrendatarios
// API: POST /api/arrendatarios — crea nuevo arrendatario
// BRD: PR-001, RN-001, RN-015, RN-018, CB-007, CA-002, CA-008 | SPEC §4.2 §4.3

import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { validarHabitacionDisponible } from "@/lib/validaciones/pagos";
import { validarRut } from "@/lib/negocio/rut";
import { LIMITES } from "@/lib/validaciones/limites";
import { validarPrimerPago } from "@/lib/validaciones/alta";
import { mesesBackfill, planAlta } from "@/lib/negocio/alta";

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
      primerPagoEstado, // RN-015: "completo" | "parcial"
      primerPagoMonto, // monto recibido al entrar (con "completo" puede venir vacío: es el arriendo)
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
    const fechaEntradaDate = new Date(fechaEntrada + "T12:00:00.000Z");
    const ahora = new Date();

    // RN-015: completo = el arriendo; parcial = 0 < recibido < arriendo, y solo si el mes de
    // entrada es el último vencido (D-09). Misma validación y mismo mensaje que el formulario.
    const primerPago = validarPrimerPago({
      estado: primerPagoEstado,
      primerPagoMonto,
      monto: montoNum,
      mesesPorBackfill: mesesBackfill(fechaEntradaDate, Number(fechaPagoOrig), ahora).length,
    });
    if (!primerPago.valido) {
      return NextResponse.json({ error: primerPago.error }, { status: 400 });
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

    // Qué registros de dinero deja el primer mes (lógica pura, testeada en lib/negocio/alta.test.ts).
    const plan = planAlta({
      estado: primerPago.datos.estado,
      primerPagoMonto: primerPago.datos.monto,
      monto: montoNum,
      fechaEntrada: fechaEntradaDate,
      diaPago: Number(fechaPagoOrig),
      hoy: ahora,
      ahora,
    });

    // Transacción atómica: crear Arrendatario + abono inicial + confirmaciones de mes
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

      // Plata recibida al entrar
      await tx.abono.create({
        data: { arrendatarioId: arrendatario.id, ...plan.abonoInicial },
      });

      // Confirmación del mes de entrada (solo con pago completo, D-09) + backfill D-01
      // (meses intermedios de un registro histórico)
      const confirmaciones = [
        ...(plan.confirmarMesEntrada ? [plan.confirmarMesEntrada] : []),
        ...plan.backfill,
      ];
      for (const c of confirmaciones) {
        await tx.pagoMensual.upsert({
          where: {
            arrendatarioId_mes_anio: { arrendatarioId: arrendatario.id, mes: c.mes, anio: c.anio },
          },
          create: { arrendatarioId: arrendatario.id, ...c },
          update: {},
        });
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
