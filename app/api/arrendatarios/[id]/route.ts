// API: GET /api/arrendatarios/[id] — detalle completo
// API: PUT /api/arrendatarios/[id] — editar / dar de baja
// BRD: PR-008, PR-004, RN-008, RN-010, CE-005 | SPEC §4.4 §4.5

import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { calcularEstadoPago, calcularDiasRestantes } from "@/lib/negocio/semaforo";
import { obtenerFechaPagoVigente } from "@/lib/negocio/prorroga";
import { validarHabitacionDisponible } from "@/lib/validaciones/pagos";
import { validarRut } from "@/lib/negocio/rut";
import { LIMITES } from "@/lib/validaciones/limites";

type Params = { params: Promise<{ id: string }> };

export async function GET(_req: Request, { params }: Params) {
  try {
    const { id } = await params;
    const arrendatarioId = Number(id);

    const arrendatario = await prisma.arrendatario.findUnique({
      where: { id: arrendatarioId },
      include: {
        pagos: { orderBy: [{ anio: "desc" }, { mes: "desc" }, { fechaAbono: "desc" }] },
        prorrogas: { orderBy: { createdAt: "desc" } },
      },
    });

    if (!arrendatario) {
      return NextResponse.json({ error: "Arrendatario no encontrado" }, { status: 404 });
    }

    const hoy = new Date();
    const mesActual = hoy.getMonth() + 1;
    const anioActual = hoy.getFullYear();

    // Prórroga activa del mes actual
    const prorrogaActiva =
      arrendatario.prorrogas.find(
        (p) =>
          p.tipo === "permanente" ||
          (p.tipo === "temporal" && p.mes === mesActual && p.anio === anioActual)
      ) ?? null;

    // Fecha de pago vigente este mes
    const fechaPagoVigHoy = obtenerFechaPagoVigente(
      arrendatario.fechaPagoVig,
      prorrogaActiva
        ? {
            tipo: prorrogaActiva.tipo as "temporal" | "permanente",
            nuevaFechaPago: prorrogaActiva.nuevaFechaPago,
            mes: prorrogaActiva.mes ?? undefined,
            anio: prorrogaActiva.anio ?? undefined,
          }
        : null,
      mesActual,
      anioActual
    );

    // Agrupar pagos por mes/año
    const pagosPorMesMap = new Map<
      string,
      { mes: number; anio: number; abonos: typeof arrendatario.pagos; totalAbonado: number }
    >();

    for (const pago of arrendatario.pagos) {
      const key = `${pago.anio}-${pago.mes}`;
      if (!pagosPorMesMap.has(key)) {
        pagosPorMesMap.set(key, { mes: pago.mes, anio: pago.anio, abonos: [], totalAbonado: 0 });
      }
      const entry = pagosPorMesMap.get(key)!;
      entry.abonos.push(pago);
      entry.totalAbonado += pago.monto;
    }

    const pagosPorMes = Array.from(pagosPorMesMap.values()).map((entry) => ({
      mes: entry.mes,
      anio: entry.anio,
      abonos: entry.abonos.map((p) => ({
        id: p.id,
        monto: p.monto,
        fechaAbono: p.fechaAbono.toISOString(),
      })),
      totalAbonado: entry.totalAbonado,
      estadoPago: calcularEstadoPago(
        arrendatario.monto,
        entry.totalAbonado,
        fechaPagoVigHoy,
        hoy,
        entry.mes,
        entry.anio
      ),
    }));

    // Abonado del mes actual
    const abonadoMesActual =
      pagosPorMesMap.get(`${anioActual}-${mesActual}`)?.totalAbonado ?? 0;

    const estadoPagoMesActual = calcularEstadoPago(
      arrendatario.monto,
      abonadoMesActual,
      fechaPagoVigHoy,
      hoy,
      mesActual,
      anioActual
    );

    const diasRestantes = calcularDiasRestantes(fechaPagoVigHoy, hoy);

    // Deuda de penalización pendiente
    const deudaPendiente = arrendatario.prorrogas.find(
      (p) => p.tipo === "permanente" && !p.penalizacionPagada && (p.deudaPenalizacion ?? 0) > 0
    );

    return NextResponse.json({
      data: {
        id: arrendatario.id,
        nombre: arrendatario.nombre,
        telefono: arrendatario.telefono,
        habitacion: arrendatario.habitacion,
        fechaEntrada: arrendatario.fechaEntrada.toISOString(),
        fechaPagoOrig: arrendatario.fechaPagoOrig,
        fechaPagoVig: arrendatario.fechaPagoVig,
        fechaPagoVigHoy,
        monto: arrendatario.monto,
        estado: arrendatario.estado,
        estadoPagoMesActual,
        diasRestantes,
        pagosPorMes,
        prorrogaActiva: prorrogaActiva
          ? {
              id: prorrogaActiva.id,
              tipo: prorrogaActiva.tipo,
              nuevaFechaPago: prorrogaActiva.nuevaFechaPago,
              mes: prorrogaActiva.mes,
              anio: prorrogaActiva.anio,
            }
          : null,
        deudaPenalizacion: deudaPendiente
          ? { monto: deudaPendiente.deudaPenalizacion, pagada: false }
          : null,
      },
    });
  } catch (error) {
    console.error("[GET /api/arrendatarios/[id]]", error);
    return NextResponse.json({ error: "Error al obtener arrendatario" }, { status: 500 });
  }
}

export async function PUT(request: Request, { params }: Params) {
  try {
    const { id } = await params;
    const arrendatarioId = Number(id);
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
      monto,
      fechaEntrada,
      fechaPagoOrig,
      estado,
    } = body;

    if (tipoIdentificacion === "rut" && identificacion && !validarRut(identificacion)) {
      return NextResponse.json({ error: "RUT inválido" }, { status: 400 });
    }
    // Si se actualiza a RUT, identificación + dirección son obligatorias
    if (tipoIdentificacion === "rut") {
      if (identificacion !== undefined && !identificacion) {
        return NextResponse.json(
          { error: "El RUT es obligatorio para arrendatarios chilenos" },
          { status: 400 }
        );
      }
      if (direccion !== undefined && !direccion) {
        return NextResponse.json(
          { error: "La dirección es obligatoria para arrendatarios con RUT chileno" },
          { status: 400 }
        );
      }
    }

    // Bounds checking — defensa en profundidad
    if (nombre !== undefined && (typeof nombre !== "string" ||
        nombre.length < LIMITES.NOMBRE_MIN || nombre.length > LIMITES.NOMBRE_MAX)) {
      return NextResponse.json({ error: "Nombre inválido (2 a 100 caracteres)" }, { status: 400 });
    }
    if (telefono !== undefined && (typeof telefono !== "string" || !/^\d+$/.test(telefono) ||
        telefono.length < LIMITES.TELEFONO_MIN || telefono.length > LIMITES.TELEFONO_MAX)) {
      return NextResponse.json({ error: "Teléfono inválido (8 a 15 dígitos)" }, { status: 400 });
    }
    if (identificacion && String(identificacion).length > LIMITES.IDENTIFICACION_MAX) {
      return NextResponse.json({ error: "Identificación demasiado larga" }, { status: 400 });
    }
    if (direccion && String(direccion).length > LIMITES.DIRECCION_MAX) {
      return NextResponse.json({ error: "Dirección demasiado larga" }, { status: 400 });
    }
    if (nombreEmergencia && String(nombreEmergencia).length > LIMITES.NOMBRE_MAX) {
      return NextResponse.json({ error: "Contacto de emergencia demasiado largo" }, { status: 400 });
    }
    if (telefonoEmergencia && (!/^\d+$/.test(String(telefonoEmergencia)) ||
        String(telefonoEmergencia).length > LIMITES.TELEFONO_MAX)) {
      return NextResponse.json({ error: "Teléfono de emergencia inválido" }, { status: 400 });
    }
    if (monto !== undefined) {
      const montoNum = Number(monto);
      if (montoNum < LIMITES.MONTO_MIN || montoNum > LIMITES.MONTO_MAX) {
        return NextResponse.json({ error: "Monto fuera de rango permitido" }, { status: 400 });
      }
    }
    if (fechaPagoOrig !== undefined) {
      const diaNum = Number(fechaPagoOrig);
      if (diaNum < LIMITES.DIA_PAGO_MIN || diaNum > LIMITES.DIA_PAGO_MAX) {
        return NextResponse.json({ error: "Día de pago inválido (1 a 31)" }, { status: 400 });
      }
    }

    const actual = await prisma.arrendatario.findUnique({
      where: { id: arrendatarioId },
    });
    if (!actual) {
      return NextResponse.json({ error: "Arrendatario no encontrado" }, { status: 404 });
    }

    // RN-010: si cambia habitación o piso, verificar que esté libre
    const nuevoPiso = piso ?? actual.piso;
    const nuevaHabitacion = habitacion ?? actual.habitacion;
    if (nuevoPiso !== actual.piso || nuevaHabitacion !== actual.habitacion) {
      const ocupadas = await prisma.arrendatario.findMany({
        where: { estado: "activo", id: { not: arrendatarioId } },
        select: { piso: true, habitacion: true },
      });
      const validacion = validarHabitacionDisponible(
        Number(nuevoPiso),
        Number(nuevaHabitacion),
        ocupadas
      );
      if (!validacion.valido) {
        return NextResponse.json({ error: validacion.error }, { status: 409 });
      }
    }

    const actualizado = await prisma.arrendatario.update({
      where: { id: arrendatarioId },
      data: {
        ...(nombre && { nombre: nombre.trim() }),
        ...(tipoIdentificacion && { tipoIdentificacion: tipoIdentificacion.trim() }),
        ...(identificacion !== undefined && { identificacion: identificacion?.trim() ?? null }),
        ...(direccion !== undefined && { direccion: direccion?.trim() ?? null }),
        ...(telefono && { telefono: telefono.trim() }),
        ...(nombreEmergencia !== undefined && {
          nombreEmergencia: nombreEmergencia?.trim() || null,
        }),
        ...(telefonoEmergencia !== undefined && {
          telefonoEmergencia: telefonoEmergencia?.trim() || null,
        }),
        ...(piso && { piso: Number(piso) }),
        ...(habitacion && { habitacion: Number(habitacion) }),
        ...(monto && { monto: Number(monto) }),
        ...(fechaEntrada && { fechaEntrada: new Date(fechaEntrada) }),
        // Si cambia día de pago, actualizar también el vigente
        // (la fecha "vigente" se reajusta automáticamente; las prórrogas
        // activas siguen aplicando por la lógica de obtenerFechaPagoVigente)
        ...(fechaPagoOrig && {
          fechaPagoOrig: Number(fechaPagoOrig),
          fechaPagoVig: Number(fechaPagoOrig),
        }),
        ...(estado === "baja" && { estado: "baja" }),
      },
    });

    return NextResponse.json({ data: { id: actualizado.id } });
  } catch (error) {
    console.error("[PUT /api/arrendatarios/[id]]", error);
    return NextResponse.json({ error: "Error al actualizar arrendatario" }, { status: 500 });
  }
}
