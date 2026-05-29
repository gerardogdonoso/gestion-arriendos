// Vista detalle del arrendatario

import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { calcularEstadoPago, calcularDiasParaProximoPago } from "@/lib/negocio/semaforo";
import { obtenerFechaPagoVigente } from "@/lib/negocio/prorroga";
import SemaforoEstado from "@/components/pagos/SemaforoEstado";
import BajaButton from "@/components/arrendatarios/BajaButton";
import PagarMesButton from "@/components/pagos/PagarMesButton";
import HistorialPagosLista from "@/components/pagos/HistorialPagosLista";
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
      abonos: { orderBy: { fechaAbono: "desc" } },
      pagosMensuales: { orderBy: [{ anio: "desc" }, { mes: "desc" }] },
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

  const pagoMesActual = arrendatario.pagosMensuales.find(
    (p) => p.mes === mesActual && p.anio === anioActual
  );
  const mesActualPagado = !!pagoMesActual;

  const estadoMes = calcularEstadoPago(
    fechaPagoVigHoy,
    hoy,
    mesActual,
    anioActual,
    mesActualPagado
  );

  const diasRestantes = calcularDiasParaProximoPago(fechaPagoVigHoy, hoy, mesActualPagado);

  // Total abonos disponibles (para lógica del botón "Pagar con abonos")
  const totalAbonos = arrendatario.abonos.reduce((s, a) => s + a.monto, 0);
  const totalPagadoConfirmado = arrendatario.pagosMensuales.reduce((s, p) => s + p.monto, 0);
  const abonosDisponibles = Math.max(0, totalAbonos - totalPagadoConfirmado);

  const deudaPendiente = arrendatario.prorrogas.find(
    (p) => p.tipo === "permanente" && !p.penalizacionPagada && (p.deudaPenalizacion ?? 0) > 0
  );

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

  // Abonos para el componente (ISO strings)
  const abonosEntries = arrendatario.abonos.map((a) => ({
    id: a.id,
    monto: a.monto,
    fechaAbono: a.fechaAbono.toISOString(),
  }));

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
          <div className="flex items-center justify-between">
            <h2 className="font-semibold text-gray-800">Datos de pago</h2>
            <Link
              href={`/arrendatarios/${arrendatario.id}/editar-pago`}
              className="text-xs font-medium text-blue-600 hover:text-blue-700"
            >
              Editar
            </Link>
          </div>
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
            <div className="col-span-2">
              <p className="text-gray-500 mb-1">
                {diasRestantes >= 0 ? "Días para próximo pago" : "Días vencido"}
              </p>
              <p className={`font-bold ${diasRestantes < 0 ? "text-red-600" : "text-gray-900"}`}>
                {Math.abs(diasRestantes)} días
              </p>
            </div>
          </div>

          {/* Abonos recibidos — dentro de datos de pago */}
          <div className="border-t border-gray-100 pt-3">
            <div className="flex items-center justify-between mb-2">
              <p className="text-sm text-gray-500">Abonos recibidos</p>
              <p className="text-sm font-medium">
                ${totalAbonos.toLocaleString("es-CL")}
                <span className="text-gray-400 font-normal"> / ${arrendatario.monto.toLocaleString("es-CL")}</span>
              </p>
            </div>
            <div className="w-full bg-gray-200 rounded-full h-1.5 overflow-hidden mb-3">
              <div
                className={`h-full rounded-full ${totalAbonos >= arrendatario.monto ? "bg-green-500" : "bg-blue-400"}`}
                style={{ width: `${Math.min(100, Math.round((totalAbonos / arrendatario.monto) * 100))}%` }}
              />
            </div>
            {abonosEntries.length === 0 ? (
              <p className="text-xs text-gray-400 italic text-center py-1">Sin abonos registrados</p>
            ) : (
              <HistorialPagosLista abonos={abonosEntries} />
            )}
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

        {/* Acciones */}
        <div className="flex gap-2">
          <PagarMesButton
            arrendatarioId={arrendatario.id}
            mesActual={mesActual}
            anioActual={anioActual}
            mesYaPagado={mesActualPagado}
            totalAbonos={abonosDisponibles}
            monto={arrendatario.monto}
          />
          <Link
            href={`/arrendatarios/${arrendatario.id}/pago`}
            className="flex-1 bg-blue-600 text-white text-sm font-medium py-2.5 rounded-lg text-center hover:bg-blue-700 transition-colors"
          >
            + Abono
          </Link>
          <Link
            href={`/arrendatarios/${arrendatario.id}/prorroga`}
            className="flex-1 bg-gray-100 text-gray-700 text-sm font-medium py-2.5 rounded-lg text-center hover:bg-gray-200 transition-colors"
          >
            Prórroga
          </Link>
        </div>

        {/* Pagos mensuales confirmados */}
        {arrendatario.pagosMensuales.length > 0 && (
          <div className="bg-white rounded-xl border border-gray-200 p-4">
            <h2 className="font-semibold text-gray-800 mb-3">Pagos confirmados</h2>
            <div className="space-y-2">
              {arrendatario.pagosMensuales.slice(0, 6).map((p) => (
                <div key={p.id} className="flex justify-between items-center text-sm">
                  <span className="text-gray-700">{MESES[p.mes]} {p.anio}</span>
                  <div className="flex items-center gap-2">
                    <span className="text-gray-600">${p.monto.toLocaleString("es-CL")}</span>
                    <span className="text-xs text-gray-400">
                      {new Date(p.confirmadoEn).toLocaleDateString("es-CL")}
                    </span>
                    <span className="w-2.5 h-2.5 rounded-full bg-green-500 inline-block" />
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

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
