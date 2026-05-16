"use client";

// Botón "Dar de baja" con confirmación
// BRD: PR-004 | SPEC §2.3

import { useState } from "react";
import { useRouter } from "next/navigation";

type Props = {
  arrendatarioId: number;
  nombre: string;
};

export default function BajaButton({ arrendatarioId, nombre }: Props) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);

  async function handleBaja() {
    const confirma = window.confirm(
      `¿Confirmas que ${nombre} se va?\nLa habitación quedará disponible.`
    );
    if (!confirma) return;

    setLoading(true);
    try {
      const res = await fetch(`/api/arrendatarios/${arrendatarioId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ estado: "baja" }),
      });
      if (res.ok) {
        router.push("/");
        router.refresh();
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <button
      onClick={handleBaja}
      disabled={loading}
      className="w-full border border-red-300 text-red-600 text-sm font-medium py-2.5 rounded-lg hover:bg-red-50 disabled:opacity-50 transition-colors"
    >
      {loading ? "Procesando..." : "Dar de baja"}
    </button>
  );
}
