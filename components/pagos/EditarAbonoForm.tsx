"use client";

// Formulario inline para editar un abono existente (RN-013: solo editar)

import { useState } from "react";
import { useRouter } from "next/navigation";
import { formatearMonto, parseMonto, fechaHoyLocal } from "@/lib/negocio/formato";
import { LIMITES } from "@/lib/validaciones/limites";

type Props = {
  abono: {
    id: number;
    monto: number;
    fechaAbono: string;
  };
  onCancel: () => void;
  onSuccess: () => void;
};

export default function EditarAbonoForm({ abono, onCancel, onSuccess }: Props) {
  const router = useRouter();

  const [form, setForm] = useState({
    monto: formatearMonto(abono.monto),
    fechaAbono: abono.fechaAbono.split("T")[0],
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function handleChange(e: React.ChangeEvent<HTMLInputElement>) {
    const { name, value } = e.target;
    if (name === "monto") {
      if (parseMonto(value) > LIMITES.MONTO_MAX) return;
      setForm((prev) => ({ ...prev, monto: formatearMonto(value) }));
    } else {
      setForm((prev) => ({ ...prev, [name]: value }));
    }
    setError(null);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/abonos/${abono.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          monto: parseMonto(form.monto),
          fechaAbono: form.fechaAbono,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Error al actualizar");
        return;
      }
      router.refresh();
      onSuccess();
    } catch {
      setError("Error de conexión");
    } finally {
      setLoading(false);
    }
  }

  const inputClass = "w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500";
  const labelClass = "block text-xs font-medium text-gray-700 mb-1";

  return (
    <form onSubmit={handleSubmit} className="bg-blue-50 border border-blue-200 rounded-lg p-3 mt-2 space-y-3">
      <div className="text-xs font-medium text-blue-800 mb-1">Editando abono #{abono.id}</div>

      <div>
        <label className={labelClass}>Monto</label>
        <input name="monto" type="text" inputMode="numeric" maxLength={11}
          value={form.monto} onChange={handleChange}
          placeholder="Ej: 150.000" className={inputClass} required />
      </div>

      <div>
        <label className={labelClass}>Fecha</label>
        <input name="fechaAbono" type="date" value={form.fechaAbono} onChange={handleChange}
          max={fechaHoyLocal()} className={`${inputClass} appearance-none bg-white`} required />
      </div>

      {error && (
        <div className="text-xs text-red-700 bg-red-50 border border-red-200 rounded p-2">{error}</div>
      )}

      <div className="flex gap-2">
        <button type="button" onClick={onCancel}
          className="flex-1 border border-gray-300 text-gray-700 text-xs font-medium py-1.5 rounded hover:bg-white">
          Cancelar
        </button>
        <button type="submit" disabled={loading}
          className="flex-1 bg-blue-600 text-white text-xs font-medium py-1.5 rounded hover:bg-blue-700 disabled:opacity-50">
          {loading ? "Guardando..." : "Guardar"}
        </button>
      </div>
    </form>
  );
}
