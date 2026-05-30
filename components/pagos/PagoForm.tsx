"use client";

// Formulario de registro de abono
// Abono = plata recibida, solo monto y fecha (sin mes de destino)

import { useState } from "react";
import { useRouter } from "next/navigation";
import { formatearMonto, parseMonto, fechaHoyLocal } from "@/lib/negocio/formato";
import { LIMITES } from "@/lib/validaciones/limites";

type Props = {
  arrendatarioId: number;
  monto?: number;
  abonosDisponibles?: number;
  onSuccess?: () => void;
  onCancel?: () => void;
};

export default function PagoForm({ arrendatarioId, monto, abonosDisponibles = 0, onSuccess, onCancel }: Props) {
  const router = useRouter();

  const [form, setForm] = useState({
    monto: "",
    fechaAbono: fechaHoyLocal(),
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
      const res = await fetch("/api/abonos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          arrendatarioId,
          monto: parseMonto(form.monto),
          fechaAbono: form.fechaAbono,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Error al registrar abono");
        return;
      }

      setForm({ monto: "", fechaAbono: fechaHoyLocal() });

      if (onSuccess) {
        onSuccess();
      } else {
        router.refresh();
      }
    } catch {
      setError("Error de conexión. Intenta de nuevo.");
    } finally {
      setLoading(false);
    }
  }

  const inputClass = "w-full border border-gray-300 rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500";
  const labelClass = "block text-sm font-medium text-gray-700 mb-1";

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {monto !== undefined && (
        <div className="bg-gray-50 rounded-lg px-3 py-2.5">
          <div className="flex justify-between text-xs text-gray-500 mb-1">
            <span>Abonos acumulados</span>
            <span className="font-medium text-gray-700">
              ${abonosDisponibles.toLocaleString("es-CL")}
              <span className="text-gray-400"> / ${monto.toLocaleString("es-CL")}</span>
            </span>
          </div>
          <div className="w-full bg-gray-200 rounded-full h-2 overflow-hidden">
            <div
              className={`h-full rounded-full transition-all ${abonosDisponibles >= monto ? "bg-green-500" : "bg-blue-400"}`}
              style={{ width: `${Math.min(100, Math.round((abonosDisponibles / monto) * 100))}%` }}
            />
          </div>
        </div>
      )}

      <div>
        <label htmlFor="monto" className={labelClass}>Monto del abono (CLP) *</label>
        <input
          id="monto" name="monto" type="text"
          inputMode="numeric" maxLength={11}
          value={form.monto} onChange={handleChange}
          placeholder="Ej: 150.000"
          className={inputClass} required
        />
      </div>

      <div>
        <label htmlFor="fechaAbono" className={labelClass}>Fecha del abono *</label>
        <input
          id="fechaAbono" name="fechaAbono" type="date"
          value={form.fechaAbono} onChange={handleChange}
          max={fechaHoyLocal()}
          className={`${inputClass} appearance-none bg-white`} required
        />
        <p className="text-xs text-gray-500 mt-1">Permite fechas retroactivas</p>
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 rounded-lg px-3 py-2 text-sm text-red-700">
          {error}
        </div>
      )}

      <div className="flex gap-3 pt-1">
        {onCancel && (
          <button type="button" onClick={onCancel}
            className="flex-1 border border-gray-300 text-gray-700 rounded-lg py-2.5 text-sm font-medium hover:bg-gray-50">
            Cancelar
          </button>
        )}
        <button type="submit" disabled={loading}
          className="flex-1 bg-blue-600 text-white rounded-lg py-2.5 text-sm font-medium hover:bg-blue-700 disabled:opacity-50">
          {loading ? "Registrando..." : "Registrar abono"}
        </button>
      </div>
    </form>
  );
}
