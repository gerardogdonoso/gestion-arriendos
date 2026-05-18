// Vista detalle del arrendatario
// BRD: PR-008, CE-005 | SPEC §2.3

import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { calcularEstadoPago, calcularDiasRestantes } from "@/lib/negocio/semaforo";
import { obtenerFechaPagoVigente } from "@/lib/negocio/prorroga";
import SemaforoEstado from "@/components/pagos/SemaforoEstado";
import BajaButton from "@/components/arrendatarios/BajaButton";
import AbonoItem from "@/components/pagos/AbonoItem";
import CambioHabitacionButton from "@/components/arrendatarios/CambioHabitacionButton";
import PagarPenalizacionButton from "@/components/prorrogas/PagarPenalizacionButton";
import {
  obtenerFechaAncla,
  calcularDiasPenalizacion,
} from "@/lib/negocio/penalizacion";

const MESES = [
  "", "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
  "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre",
];

export default async function ArrendatarioDetallePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  const arrendatario = await prisma.arrendatario.findUnique({
    where: { id: Number(id) },
    include: {
      pagos: { orderBy: [{ anio: "desc" }, { mes: "desc" }] },
      prorrogas: { orderBy: { createdAt: "desc" } },
    },
  });

  if (!arrendatario) notFound();

  const hoy = new Date();
  const mesActual = hoy.getMonth() + 1;
  const anioActual = hoy.getFullYear();

  const prorrogaActiva =
    arrendatario.prorrogas.find(
      (p) =>
        p.tipo === "permanente" ||
        (p.tipo === "temporal" && p.mes === mesActual && p.anio === anioActual)
    ) ?? null;

  const fechaPagoVigHoy = obtenerFechaPagoVigente(
    arrendatario.fechaPagoOrig,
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
  const pagosPorMesMap = new Map<string, { mes: number; anio: number; abonos: typeof arrendatario.pagos; total: number }>();
  for (const pago of arrendatario.pagos) {
    const key = `${pago.anio}-${pago.mes}`;
    if (!pagosPorMesMap.has(key)) {
      pagosPorMesMap.set(key, { mes: pago.mes, anio: pago.anio, abonos: [], total: 0 });
    }
    const e = pagosPorMesMap.get(key)!;
    e.abonos.push(pago);
    e.total += pago.monto;
  }

  const abonadoMes = pagosPorMesMap.get(`${anioActual}-${mesActual}`)?.total ?? 0;
  const estadoMes = calcularEstadoPago(arrendatario.monto, abonadoMes, fechaPagoVigHoy, hoy, mesActual, anioActual);
  const diasRestantes = calcularDiasRestantes(fechaPagoVigHoy, hoy);

  const deudaPendiente = arrendatario.prorrogas.find(
    (p) => p.tipo === "permanente" && !p.penalizacionPagada && (p.deudaPenalizacion ?? 0) > 0
  );

  // Días de atraso correspondientes a la deuda pendiente.
  // El ancla se calcula con las prórrogas ANTERIORES a la deuda pendiente.
  let diasPenalizacion: number | null = null;
  if (deudaPendiente) {
    const prorrogasAnteriores = arrendatario.prorrogas.filter(
      (p) => p.createdAt < deudaPendiente.createdAt
    );
    const ancla = obtenerFechaAncla(
      new Date(arrendatario.fechaEntrada),
      arrendatario.fechaPagoOrig,
      prorrogasAnteriores
    );
    diasPenalizacion = calcularDiasPenalizacion(
      ancla,
      deudaPendiente.nuevaFechaPago,
      new Date(deudaPendiente.createdAt)
    );
  }

  const tienePermanentePagada = arrendatario.prorrogas.some(
    (p) => p.tipo === "permanente" && p.penalizacionPagada
  );

  const PISOS = [{ piso: 1, total: 18 }, { piso: 2, total: 5 }];

  // Habitaciones libres (para cambio de habitación) — excluyendo la actual
  const ocupadas = await prisma.arrendatario.findMany({
    where: { estado: "activo", id: { not: arrendatario.id } },
    select: { piso: true, habitacion: true },
  });
  const ocupadasSet = new Set(ocupadas.map((a) => `${a.piso}-${a.habitacion}`));
  const habitacionesLibres = PISOS.flatMap(({ piso, total }) =>
    Array.from({ length: total }, (_, i) => ({ piso, habitacion: i + 1 })).filter(
      ({ piso: p, habitacion: h }) =>
        !ocupadasSet.has(`${p}-${h}`) &&
        !(p === arrendatario.piso && h === arrendatario.habitacion)
    )
  );

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="max-w-lg mx-auto px-4 py-6 space-y-4">

        {/* Header */}
        <div className="flex items-center gap-3">
          <Link href="/" className="text-gray-500 hover:text-gray-700 text-sm">← Volver</Link>
          <h1 className="text-xl font-bold text-gray-900 flex-1">{arrendatario.nombre}</h1>
          <SemaforoEstado estado={estadoMes} size="lg" showLabel />
        </div>

        {/* Datos de pago */}
        <div className="bg-white rounded-xl border border-gray-200 p-4 space-y-3">
          <h2 className="font-semibold text-gray-800">Datos de pago</h2>
          <div className="grid grid-cols-2 gap-3 text-sm">
            <div>
              <p className="text-gray-500">Habitación</p>
              <p className="font-medium">Piso {arrendatario.piso} · N° {arrendatario.habitacion}</p>
            </div>
            <div>
              <p className="text-gray-500">Monto mensual</p>
              <p className="font-medium">${arrendatario.monto.toLocaleString("es-CL")}</p>
            </div>
            <div>
              <p className="text-gray-500">Fecha entrada</p>
              <p className="font-medium text-xs">
                {new Date(arrendatario.fechaEntrada).toLocaleDateString("es-CL")}
                <span className="text-gray-400 ml-1">
                  ({tienePermanentePagada ? "histórica" : "inmutable"})
                </span>
              </p>
            </div>
            <div>
              <p className="text-gray-500">Día de pago</p>
              <p className="font-medium">
                Día {fechaPagoVigHoy}
                {prorrogaActiva && (
                  <span className="text-xs text-blue-600 ml-1">
                    ({prorrogaActiva.tipo === "temporal" ? "prórroga temp." : "modificado"})
                  </span>
                )}
              </p>
            </div>
            <div>
              <p className="text-gray-500">
                {estadoMes === "pagado" && diasRestantes < 0
                  ? "Estado"
                  : diasRestantes >= 0
                  ? "Días restantes"
                  : "Días vencido"}
              </p>
              <p className={`font-bold ${
                estadoMes === "pagado" && diasRestantes < 0
                  ? "text-green-600"
                  : diasRestantes < 0
                  ? "text-red-600"
                  : "text-gray-900"
              }`}>
                {estadoMes === "pagado" && diasRestantes < 0
                  ? "Al día"
                  : `${Math.abs(diasRestantes)} días`}
              </p>
            </div>
            <div>
              <p className="text-gray-500">Abonado este mes</p>
              <p className="font-medium">
                ${abonadoMes.toLocaleString("es-CL")} / ${arrendatario.monto.toLocaleString("es-CL")}
              </p>
            </div>
          </div>
        </div>

        {/* Datos personales */}
        <div className="bg-white rounded-xl border border-gray-200 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold text-gray-800">Datos personales</h2>
            <Link
              href={`/arrendatarios/${arrendatario.id}/editar`}
              className="text-xs font-medium text-blue-600 hover:text-blue-700"
            >
              Editar
            </Link>
          </div>
          <div className="grid grid-cols-2 gap-3 text-sm">
            <div className="col-span-2">
              <p className="text-gray-500">Nombre</p>
              <p className="font-medium">{arrendatario.nombre}</p>
            </div>
            <div>
              <p className="text-gray-500">
                {arrendatario.tipoIdentificacion === "rut" ? "RUT"
                  : arrendatario.tipoIdentificacion === "pasaporte" ? "Pasaporte"
                  : arrendatario.tipoIdentificacion === "dni" ? "DNI"
                  : "Identificación"}
              </p>
              <p className="font-medium">{arrendatario.identificacion ?? "—"}</p>
            </div>
            <div>
              <p className="text-gray-500">Teléfono</p>
              <p className="font-medium">{arrendatario.telefono}</p>
            </div>
            <div className="col-span-2">
              <p className="text-gray-500">Dirección</p>
              <p className="font-medium">{arrendatario.direccion ?? "—"}</p>
            </div>
          </div>
          {(arrendatario.nombreEmergencia || arrendatario.telefonoEmergencia) && (
            <div className="border-t border-gray-100 pt-3 mt-3">
              <p className="text-xs font-semibold text-gray-600 uppercase tracking-wide mb-2">
                Contacto de emergencia
              </p>
              <div className="grid grid-cols-2 gap-3 text-sm">
                <div>
                  <p className="text-gray-500">Nombre</p>
                  <p className="font-medium">{arrendatario.nombreEmergencia ?? "—"}</p>
                </div>
                <div>
                  <p className="text-gray-500">Teléfono</p>
                  <p className="font-medium">{arrendatario.telefonoEmergencia ?? "—"}</p>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Deuda penalización */}
        {deudaPendiente && (
          <div className="bg-orange-50 border border-orange-200 rounded-xl p-4 space-y-3">
            <div>
              <h2 className="font-semibold text-orange-800 mb-1">Deuda penalización</h2>
              <p className="text-2xl font-bold text-orange-900">
                ${(deudaPendiente.deudaPenalizacion ?? 0).toLocaleString("es-CL")}
              </p>
              <p className="text-xs text-orange-700 mt-1">
                Corresponde a <strong>{diasPenalizacion} días de atraso</strong>
                {" · "}
                Prórroga del {new Date(deudaPendiente.createdAt).toLocaleDateString("es-CL")}
                {" · "}
                Nueva fecha: {new Date(deudaPendiente.nuevaFechaPago).toLocaleDateString("es-CL")}
              </p>
            </div>
            <PagarPenalizacionButton
              prorrogaId={deudaPendiente.id}
              monto={deudaPendiente.deudaPenalizacion ?? 0}
            />
          </div>
        )}

        {/* Acciones rápidas */}
        <div className="flex gap-2">
          <Link
            href={`/arrendatarios/${arrendatario.id}/pago`}
            className="flex-1 bg-blue-600 text-white text-sm font-medium py-2.5 rounded-lg text-center hover:bg-blue-700 transition-colors"
          >
            + Registrar abono
          </Link>
          <Link
            href={`/arrendatarios/${arrendatario.id}/prorroga`}
            className="flex-1 bg-gray-100 text-gray-700 text-sm font-medium py-2.5 rounded-lg text-center hover:bg-gray-200 transition-colors"
          >
            Prórroga
          </Link>
        </div>

        {/* Historial de pagos */}
        <div className="bg-white rounded-xl border border-gray-200 p-4">
          <h2 className="font-semibold text-gray-800 mb-3">Historial de pagos</h2>
          {pagosPorMesMap.size === 0 ? (
            <p className="text-sm text-gray-400 italic">Sin pagos registrados</p>
          ) : (
            <div className="space-y-3">
              {Array.from(pagosPorMesMap.values()).map((entry) => {
                const estadoEntry = calcularEstadoPago(
                  arrendatario.monto, entry.total, fechaPagoVigHoy, hoy, entry.mes, entry.anio
                );
                return (
                  <div key={`${entry.anio}-${entry.mes}`} className="border-b border-gray-100 last:border-0 pb-3 last:pb-0">
                    <div className="flex items-center justify-between mb-1.5">
                      <span className="text-sm font-medium text-gray-800">
                        {MESES[entry.mes]} {entry.anio}
                      </span>
                      <div className="flex items-center gap-2">
                        <span className="text-sm text-gray-600">
                          ${entry.total.toLocaleString("es-CL")}
                        </span>
                        <SemaforoEstado estado={estadoEntry} size="sm" />
                      </div>
                    </div>
                    <div className="space-y-1">
                      {entry.abonos.map((abono) => (
                        <AbonoItem
                          key={abono.id}
                          pago={{
                            id: abono.id,
                            monto: abono.monto,
                            fechaAbono: abono.fechaAbono.toISOString(),
                            mes: entry.mes,
                            anio: entry.anio,
                          }}
                        />
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Acciones avanzadas */}
        {arrendatario.estado === "activo" && (
          <>
            <CambioHabitacionButton
              arrendatarioId={arrendatario.id}
              pisoActual={arrendatario.piso}
              habitacionActual={arrendatario.habitacion}
              montoActual={arrendatario.monto}
              habitacionesLibres={habitacionesLibres}
            />
            <BajaButton arrendatarioId={arrendatario.id} nombre={arrendatario.nombre} />
          </>
        )}
        {arrendatario.estado === "baja" && (
          <div className="bg-gray-100 rounded-xl p-4 text-sm text-gray-500 text-center">
            Arrendatario dado de baja
          </div>
        )}
      </div>
    </div>
  );
}
