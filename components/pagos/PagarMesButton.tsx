"use client";

// Botón de pago rápido: marca el mes presente como pagado completo en 1 clic.
// Deshabilitado si ya hay cualquier abono registrado este mes.

import { useState } from "react";
import { useRouter } from "next/navigation";

type Props = {
  arrendatarioId: number;
  montoEsperado: number;
  abonadoMes: number;
  mesActual: number;
  anioActual: number;
};

export default function PagarMesButton({
  arrendatarioId,
  montoEsperado,
  abonadoMes,
  mesActual,
  anioActual,
}: Props) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const yaPagado = abonadoMes >= montoEsperado;
  const tieneAbonoParcial = abonadoMes > 0 && abonadoMes < montoEsperado;
  const disabled = yaPagado || tieneAbonoParcial || loading;

  const tooltip = yaPagado
    ? "Este mes ya está pagado"
    : tieneAbonoParcial
    ? `Hay un abono parcial de $${abonadoMes.toLocaleString("es-CL")} — usa "+ Abono" para completar`
    : "Marcar el mes presente como pagado completo";

  async function handleClick() {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/pagos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          arrendatarioId,
          mes: mesActual,
          anio: anioActual,
          monto: montoEsperado,
          fechaAbono: new Date().toISOString().split("T")[0],
        }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setError(data.error ?? "Error al registrar pago");
        return;
      }
      router.refresh();
    } catch {
      setError("Error de conexión");
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      <button
        onClick={handleClick}
        disabled={disabled}
        title={tooltip}
        className={`flex-1 text-sm font-medium py-2.5 rounded-lg transition-colors ${
          disabled
            ? "bg-gray-100 text-gray-400 cursor-not-allowed"
            : "bg-green-600 text-white hover:bg-green-700"
        }`}
      >
        {loading ? "Pagando..." : "✓ Pagado"}
      </button>
      {error && (
        <div className="absolute -mt-12 bg-red-50 border border-red-200 rounded px-2 py-1 text-xs text-red-700">
          {error}
        </div>
      )}
    </>
  );
}
