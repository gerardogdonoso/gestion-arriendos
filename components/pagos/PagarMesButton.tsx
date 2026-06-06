"use client";

// Botón para confirmar el pago del mes.
// Si hay abonos suficientes → "Pagar con abonos"
// Si no → "Confirmar pago"
// El admin siempre decide cuándo cerrar el mes.

import { useState } from "react";
import { useRouter } from "next/navigation";

type Props = {
  arrendatarioId: number;
  mesActual: number;
  anioActual: number;
  mesYaPagado: boolean;
  esAlDia: boolean;
  esPendiente?: boolean; // vence en 1-2 días → "Por vencer" en vez de "Al día"
  totalAbonos: number;
  monto: number;
};

export default function PagarMesButton({
  arrendatarioId,
  mesActual,
  anioActual,
  mesYaPagado,
  esAlDia,
  esPendiente = false,
  totalAbonos,
  monto,
}: Props) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (mesYaPagado) {
    return (
      <div className="flex-1 bg-gray-100 text-gray-400 text-sm font-medium py-2.5 rounded-lg text-center cursor-not-allowed">
        ✓ Mes pagado
      </div>
    );
  }

  if (esAlDia) {
    return (
      <div className="flex-1 bg-gray-100 text-gray-400 text-sm font-medium py-2.5 rounded-lg text-center cursor-not-allowed">
        {esPendiente ? "Por vencer" : "Al día"}
      </div>
    );
  }

  const hayAbonos = totalAbonos > 0;
  const tieneCreditos = totalAbonos >= monto;

  async function handleClick() {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/pagos-mensuales", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ arrendatarioId, mes: mesActual, anio: anioActual }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setError(data.error ?? "Error al confirmar pago");
        return;
      }
      router.refresh();
    } catch {
      setError("Error de conexión");
    } finally {
      setLoading(false);
    }
  }

  // Bloquear solo si hay abonos registrados pero no alcanzan para un mes completo.
  // Si no hay abonos en absoluto → flujo directo "Confirmar pago" como antes.
  if (hayAbonos && !tieneCreditos) {
    return (
      <div className="flex-1 bg-gray-100 text-gray-400 text-sm font-medium py-2.5 rounded-lg text-center cursor-not-allowed">
        Abonos insuficientes
      </div>
    );
  }

  return (
    <>
      <button
        onClick={handleClick}
        disabled={loading}
        className="flex-1 bg-green-600 text-white text-sm font-medium py-2.5 rounded-lg hover:bg-green-700 disabled:opacity-50 transition-colors"
      >
        {loading ? "Confirmando..." : hayAbonos ? "Pagar con abonos" : "Confirmar pago"}
      </button>
      {error && (
        <div className="absolute -mt-12 bg-red-50 border border-red-200 rounded px-2 py-1 text-xs text-red-700">
          {error}
        </div>
      )}
    </>
  );
}
