"use client";

// Anula una prórroga temporal vigente: sale de «Vigentes», no avisa y queda en el historial.
// BRD: RN-023 | SPEC §2.6

import { useState } from "react";
import { useRouter } from "next/navigation";

type Props = {
  prorrogaId: number;
  nombre: string;
  /** Fecha comprometida, ya formateada (DD-MM-AAAA). */
  fecha: string;
};

export default function AnularProrrogaButton({ prorrogaId, nombre, fecha }: Props) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleAnular() {
    const confirma = window.confirm(
      `¿Anular la prórroga de ${nombre} (pagaba el ${fecha})?\n\n` +
        "Deja de avisar ese día y queda en el historial como «Anulada». No se puede deshacer: si fue un error, registra una prórroga nueva."
    );
    if (!confirma) return;

    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/prorrogas/${prorrogaId}/anular`, { method: "PATCH" });
      if (res.ok) {
        router.refresh();
      } else {
        const body = await res.json().catch(() => null);
        setError(body?.error ?? "No se pudo anular");
      }
    } catch {
      setError("No se pudo anular: revisa la conexión");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex flex-col items-end">
      <button
        type="button"
        onClick={handleAnular}
        disabled={loading}
        className="min-h-11 text-sm font-medium text-red-700 px-3 py-2 rounded-lg hover:bg-red-50 disabled:opacity-50 transition-colors"
      >
        {loading ? "Anulando…" : "Anular"}
      </button>
      {error && <span className="text-xs text-red-700">{error}</span>}
    </div>
  );
}
