// Página rápida de registro de abonos por arrendatario

export const dynamic = "force-dynamic";

import Link from "next/link";
import { prisma } from "@/lib/db";
import SemaforoEstado from "@/components/pagos/SemaforoEstado";
import { calcularEstadoPago, calcularDiasRestantes, tieneDeudaVencida } from "@/lib/negocio/semaforo";

export default async function PagosPage() {
  const hoy = new Date();
  const mesActual = hoy.getMonth() + 1;
  const anioActual = hoy.getFullYear();

  const arrendatarios = await prisma.arrendatario.findMany({
    where: { estado: "activo" },
    include: {
      pagosMensuales: {},
      abonos: { orderBy: { fechaAbono: "desc" }, take: 1 },
    },
  });

  const listaConEstado = arrendatarios
    .map((arr) => {
      const pagoConfirmado = arr.pagosMensuales.some(
        (p) => p.mes === mesActual && p.anio === anioActual
      );
      const deudaVencida = tieneDeudaVencida(
        arr.pagosMensuales,
        arr.fechaEntrada,
        mesActual,
        anioActual
      );
      return {
        ...arr,
        estadoPago: calcularEstadoPago(
          arr.fechaPagoVig, hoy, mesActual, anioActual, pagoConfirmado, deudaVencida
        ),
        diasRestantes: calcularDiasRestantes(arr.fechaPagoVig, hoy),
        ultimoAbonoMs: arr.abonos[0]?.fechaAbono.getTime() ?? 0,
        pagoConfirmado,
      };
    })
    .sort((a, b) => b.ultimoAbonoMs - a.ultimoAbonoMs);

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="max-w-2xl mx-auto px-4 py-6">
        <div className="flex items-center gap-3 mb-6">
          <Link href="/" className="text-gray-500 hover:text-gray-700 text-sm">← Volver</Link>
          <div>
            <h1 className="text-xl font-bold text-gray-900">Registrar abonos</h1>
            <p className="text-sm text-gray-500">Ordenados por último abono registrado</p>
          </div>
        </div>

        {listaConEstado.length === 0 ? (
          <div className="bg-white rounded-xl border border-gray-200 p-6 text-center text-sm text-gray-400">
            No hay arrendatarios activos
          </div>
        ) : (
          <ul className="space-y-2">
            {listaConEstado.map((arr) => (
              <li key={arr.id}>
                <Link
                  href={`/arrendatarios/${arr.id}/pago`}
                  className="flex items-center gap-3 bg-white rounded-xl border border-gray-200 p-3 hover:bg-gray-50 hover:border-blue-300 transition-colors"
                >
                  <SemaforoEstado estado={arr.estadoPago} size="lg" />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-medium text-gray-900 truncate">{arr.nombre}</span>
                      <span className="text-xs text-gray-400">Hab. {arr.habitacion}</span>
                    </div>
                    <div className="flex items-center gap-2 text-xs text-gray-500 mt-0.5">
                      <span>Día {arr.fechaPagoVig}</span>
                      <span>·</span>
                      <span>
                        {arr.pagoConfirmado
                          ? "Pagado"
                          : arr.diasRestantes >= 0
                          ? `${arr.diasRestantes}d restantes`
                          : `${Math.abs(arr.diasRestantes)}d vencido`}
                      </span>
                    </div>
                  </div>
                  <span className="text-blue-600 text-sm font-medium">+Abono</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
