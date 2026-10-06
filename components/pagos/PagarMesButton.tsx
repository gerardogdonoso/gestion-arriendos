"use client";

// Botón para confirmar el pago del mes.
// Sin abonos → "Confirmar pago" (verde).
// Con abonos → "Pagar con abono": gris mientras no alcanzan para un mes completo, verde cuando sí.
// El admin siempre decide cuándo cerrar el mes.

import { useState } from "react";
import { useRouter } from "next/navigation";

type Props = {
  arrendatarioId: number;
  mesActual: number;
  anioActual: number;
  mesYaPagado: boolean;
  esAlDia: boolean;
  totalAbonos: number;
  monto: number;
};

export default function PagarMesButton({
  arrendatarioId,
  mesActual,
  anioActual,
  mesYaPagado,
  esAlDia,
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
        Al día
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

  // Bloquear solo si hay abonos registrados pero no alcanzan para un mes completo: el mes
  // está "abonado", no pagado (D-09). Los montos ya salen en la barra de la ficha, así que el
  // botón lleva solo su nombre corto. Si no hay abonos en absoluto → "Confirmar pago" como antes.
  if (hayAbonos && !tieneCreditos) {
    return (
      <div className="flex-1 bg-gray-100 text-gray-500 text-sm font-medium py-2.5 rounded-lg text-center cursor-not-allowed">
        Pagar con abono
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
        {loading ? "Confirmando..." : hayAbonos ? "Pagar con abono" : "Confirmar pago"}
      </button>
      {error && (
        <div className="absolute -mt-12 bg-red-50 border border-red-200 rounded px-2 py-1 text-xs text-red-700">
          {error}
        </div>
      )}
    </>
  );
}
