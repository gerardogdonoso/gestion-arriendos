"use client";

// Botón para marcar penalización como pagada (irreversible)
// BRD: RN-004 actualizada | SPEC §2.3

import { useState } from "react";
import { useRouter } from "next/navigation";

type Props = {
  prorrogaId: number;
  monto: number;
};

export default function PagarPenalizacionButton({ prorrogaId, monto }: Props) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);

  async function handlePagar() {
    const confirma = window.confirm(
      `¿Confirmas que recibiste el pago de penalización de $${monto.toLocaleString("es-CL")}?\n\nEsta acción es irreversible.`
    );
    if (!confirma) return;

    setLoading(true);
    try {
      const res = await fetch(`/api/prorrogas/${prorrogaId}/pagar`, {
        method: "PATCH",
      });
      if (res.ok) router.refresh();
    } finally {
      setLoading(false);
    }
  }

  return (
    <button
      onClick={handlePagar}
      disabled={loading}
      className="w-full sm:w-auto bg-orange-600 text-white text-sm font-medium px-4 py-2 rounded-lg hover:bg-orange-700 disabled:opacity-50 transition-colors"
    >
      {loading ? "Marcando..." : "Marcar como pagada"}
    </button>
  );
}
