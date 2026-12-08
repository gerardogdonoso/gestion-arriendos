// API: GET /api/arrendatarios/[id] — detalle completo
// API: PUT /api/arrendatarios/[id] — editar / dar de baja
// BRD: PR-008, PR-004, RN-008, RN-010, CE-005 | SPEC §4.4 §4.5

import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import {
  calcularEstadoPago,
  calcularDiasRestantes,
  tieneDeudaVencida,
  mesesImpagosLista,
  ymdEnChile,
} from "@/lib/negocio/semaforo";
import { creditoDisponible } from "@/lib/negocio/abonos";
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
        abonos: { orderBy: { fechaAbono: "desc" } },
        pagosMensuales: { orderBy: [{ anio: "desc" }, { mes: "desc" }] },
        // RN-023: una prórroga anulada no cuenta para la fecha de pago del mes
        prorrogas: { where: { anuladaEn: null }, orderBy: { createdAt: "desc" } },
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

    const pagoMesActual = arrendatario.pagosMensuales.find(
      (p) => p.mes === mesActual && p.anio === anioActual
    );
    const mesActualPagado = !!pagoMesActual;
    const deudaVencida = tieneDeudaVencida(
      arrendatario.pagosMensuales,
      arrendatario.fechaEntrada,
      mesActual,
      anioActual
    );

    const estadoPagoMesActual = calcularEstadoPago(
      fechaPagoVigHoy,
      hoy,
      mesActual,
      anioActual,
      mesActualPagado,
      deudaVencida
    );

    const diasRestantes = calcularDiasRestantes(fechaPagoVigHoy, hoy);

    const totalAbonos = arrendatario.abonos.reduce((s, a) => s + a.monto, 0);
    const totalPagadoConfirmado = arrendatario.pagosMensuales.reduce((s, p) => s + p.monto, 0);
    const abonosDisponibles = Math.max(0, totalAbonos - totalPagadoConfirmado);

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
        abonosDisponibles,
        abonos: arrendatario.abonos.map((a) => ({
          id: a.id,
          monto: a.monto,
          fechaAbono: a.fechaAbono.toISOString(),
        })),
        pagosMensuales: arrendatario.pagosMensuales.map((p) => ({
          id: p.id,
          mes: p.mes,
          anio: p.anio,
          monto: p.monto,
          confirmadoEn: p.confirmadoEn.toISOString(),
        })),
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

    // Al dar de baja: cerrar el mes final por lo REALMENTE abonado.
    // Si abonó 80.000 de 150.000 y se va, el pago final son esos 80.000 (no el
    // monto teórico). La confirmación consume los abonos del ciclo, así que el
    // dinero no se cuenta dos veces. FIFO: cierra el mes impago más antiguo.
    let cierreBaja: { mes: number; anio: number; monto: number } | null = null;
    if (estado === "baja" && actual.estado !== "baja") {
      const conPagos = await prisma.arrendatario.findUnique({
        where: { id: arrendatarioId },
        include: {
          abonos: { select: { monto: true, createdAt: true } },
          pagosMensuales: { select: { mes: true, anio: true, confirmadoEn: true, monto: true } },
        },
      });
      if (conPagos) {
        const totalAbonos = creditoDisponible(conPagos.abonos, conPagos.pagosMensuales);
        if (totalAbonos > 0) {
          const { mes: mesActual, anio: anioActual } = ymdEnChile(new Date());
          const impagos = mesesImpagosLista(
            conPagos.pagosMensuales,
            conPagos.fechaEntrada,
            mesActual,
            anioActual
          );
          if (impagos.length > 0) {
            cierreBaja = { ...impagos[0], monto: totalAbonos };
          }
        }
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
        ...(fechaEntrada && { fechaEntrada: new Date(fechaEntrada + "T12:00:00.000Z") }),
        // Si cambia día de pago, actualizar también el vigente
        // (la fecha "vigente" se reajusta automáticamente; las prórrogas
        // activas siguen aplicando por la lógica de obtenerFechaPagoVigente)
        ...(fechaPagoOrig && {
          fechaPagoOrig: Number(fechaPagoOrig),
          fechaPagoVig: Number(fechaPagoOrig),
        }),
        // fechaBaja se fija una sola vez: es la fecha real de salida y no debe
        // moverse si después se edita cualquier otro dato del arrendatario.
        ...(estado === "baja" && {
          estado: "baja",
          ...(actual.fechaBaja === null && { fechaBaja: new Date() }),
        }),
      },
    });

    if (cierreBaja) {
      await prisma.pagoMensual.upsert({
        where: {
          arrendatarioId_mes_anio: {
            arrendatarioId,
            mes: cierreBaja.mes,
            anio: cierreBaja.anio,
          },
        },
        update: { monto: cierreBaja.monto, confirmadoEn: new Date() },
        create: {
          arrendatarioId,
          mes: cierreBaja.mes,
          anio: cierreBaja.anio,
          monto: cierreBaja.monto,
          confirmadoEn: new Date(),
        },
      });
    }

    return NextResponse.json({ data: { id: actualizado.id } });
  } catch (error) {
    console.error("[PUT /api/arrendatarios/[id]]", error);
    return NextResponse.json({ error: "Error al actualizar arrendatario" }, { status: 500 });
  }
}
