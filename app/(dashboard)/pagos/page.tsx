// Página rápida de registro de pagos por arrendatario
// BRD: PR-002, PR-ALT-001 | SPEC §2.5

export const dynamic = "force-dynamic";

import Link from "next/link";
import { prisma } from "@/lib/db";
import SemaforoEstado from "@/components/pagos/SemaforoEstado";
import { calcularEstadoPago, calcularDiasRestantes } from "@/lib/negocio/semaforo";

export default async function PagosPage() {
  const hoy = new Date();
  const mesActual = hoy.getMonth() + 1;
  const anioActual = hoy.getFullYear();

  // Lista de arrendatarios activos
  const arrendatarios = await prisma.arrendatario.findMany({
    where: { estado: "activo" },
    include: {
      pagos: { where: { mes: mesActual, anio: anioActual } },
    },
  });

  // Fecha del último abono registrado por arrendatario (cualquier mes)
  const ultimosAbonos = await prisma.pago.groupBy({
    by: ["arrendatarioId"],
    where: { arrendatarioId: { in: arrendatarios.map((a) => a.id) } },
    _max: { fechaAbono: true },
  });
  const ultimoPorArr = new Map(
    ultimosAbonos.map((u) => [u.arrendatarioId, u._max.fechaAbono?.getTime() ?? 0])
  );

  const listaConEstado = arrendatarios
    .map((arr) => {
      const totalAbonado = arr.pagos.reduce((s, p) => s + p.monto, 0);
      return {
        ...arr,
        totalAbonado,
        estadoPago: calcularEstadoPago(
          arr.monto, totalAbonado, arr.fechaPagoVig, hoy, mesActual, anioActual
        ),
        diasRestantes: calcularDiasRestantes(arr.fechaPagoVig, hoy),
        ultimoAbonoMs: ultimoPorArr.get(arr.id) ?? 0,
      };
    })
    .sort((a, b) => b.ultimoAbonoMs - a.ultimoAbonoMs);

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="max-w-2xl mx-auto px-4 py-6">
        <div className="flex items-center gap-3 mb-6">
          <Link href="/" className="text-gray-500 hover:text-gray-700 text-sm">← Volver</Link>
          <div>
            <h1 className="text-xl font-bold text-gray-900">Registrar pagos</h1>
            <p className="text-sm text-gray-500">
              Ordenados por último abono registrado
            </p>
          </div>
        </div>

        {listaConEstado.length === 0 ? (
          <div className="bg-white rounded-xl border border-gray-200 p-6 text-center text-sm text-gray-400">
            No hay arrendatarios activos
          </div>
        ) : (
          <ul className="space-y-2">
            {listaConEstado.map((arr) => {
              const pendiente = Math.max(0, arr.monto - arr.totalAbonado);
              return (
                <li key={arr.id}>
                  <Link
                    href={`/arrendatarios/${arr.id}/pago`}
                    className="flex items-center gap-3 bg-white rounded-xl border border-gray-200 p-3 hover:bg-gray-50 hover:border-blue-300 transition-colors"
                  >
                    <SemaforoEstado estado={arr.estadoPago} size="lg" />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-medium text-gray-900 truncate">
                          {arr.nombre}
                        </span>
                        <span className="text-xs text-gray-400">
                          Hab. {arr.habitacion}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 text-xs text-gray-500 mt-0.5">
                        <span>Día {arr.fechaPagoVig}</span>
                        <span>·</span>
                        <span>
                          {arr.diasRestantes >= 0
                            ? `${arr.diasRestantes}d restantes`
                            : `${Math.abs(arr.diasRestantes)}d vencido`}
                        </span>
                        {pendiente > 0 && (
                          <>
                            <span>·</span>
                            <span className="text-orange-600 font-medium">
                              Falta ${pendiente.toLocaleString("es-CL")}
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                    <span className="text-blue-600 text-sm font-medium">
                      +Abono
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
