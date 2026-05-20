"use client";

// Formulario para cambiar habitación + opcional nuevo monto
// BRD: PR-ALT-004, RN-010, RN-008, CB-007 | SPEC §3.7

import { useState } from "react";
import { useRouter } from "next/navigation";
import { formatearMonto, parseMonto } from "@/lib/negocio/formato";
import { LIMITES } from "@/lib/validaciones/limites";

type Props = {
  arrendatarioId: number;
  pisoActual: number;
  habitacionActual: number;
  montoActual: number;
  habitacionesLibres: { piso: number; habitacion: number }[];
  onCancel: () => void;
  onSuccess: () => void;
};

export default function CambioHabitacionForm({
  arrendatarioId,
  pisoActual,
  habitacionActual,
  montoActual,
  habitacionesLibres,
  onCancel,
  onSuccess,
}: Props) {
  const router = useRouter();
  const [form, setForm] = useState({
    nuevaHabitacion: "", // formato "piso-habitacion"
    nuevoMonto: formatearMonto(montoActual),
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function handleChange(e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) {
    const { name, value } = e.target;
    if (name === "nuevoMonto") {
      if (parseMonto(value) > LIMITES.MONTO_MAX) return;
      setForm((prev) => ({ ...prev, nuevoMonto: formatearMonto(value) }));
    } else {
      setForm((prev) => ({ ...prev, [name]: value }));
    }
    setError(null);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!form.nuevaHabitacion) {
      setError("Selecciona una habitación");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const [pisoPart, habitacionPart] = form.nuevaHabitacion.split("-");
      const res = await fetch(`/api/arrendatarios/${arrendatarioId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          piso: Number(pisoPart),
          habitacion: Number(habitacionPart),
          monto: parseMonto(form.nuevoMonto),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Error al cambiar habitación");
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

  const inputClass =
    "w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500";
  const labelClass = "block text-sm font-medium text-gray-700 mb-1";

  return (
    <form onSubmit={handleSubmit} className="bg-purple-50 border border-purple-200 rounded-lg p-4 mt-2 space-y-3">
      <div className="text-sm font-medium text-purple-800">
        Cambiar habitación
      </div>
      <p className="text-xs text-purple-700">
        Todos los datos del arrendatario viajan con él.
        El nuevo monto aplica desde este mes en adelante.
      </p>

      <div>
        <label className={labelClass}>
          Nueva habitación *{" "}
          <span className="text-gray-500 font-normal">(actual: Piso {pisoActual} · Hab. {habitacionActual})</span>
        </label>
        <select
          name="nuevaHabitacion"
          value={form.nuevaHabitacion}
          onChange={handleChange}
          className={inputClass}
          required
        >
          <option value="">Seleccionar habitación libre</option>
          {habitacionesLibres.map(({ piso, habitacion }) => (
            <option key={`${piso}-${habitacion}`} value={`${piso}-${habitacion}`}>
              Piso {piso} · Habitación {habitacion}
            </option>
          ))}
        </select>
        {habitacionesLibres.length === 0 && (
          <p className="text-xs text-orange-600 mt-1">
            No hay habitaciones libres disponibles
          </p>
        )}
      </div>

      <div>
        <label className={labelClass}>
          Nuevo monto mensual (CLP) *
        </label>
        <input
          name="nuevoMonto"
          type="text"
          inputMode="numeric"
          maxLength={11}
          value={form.nuevoMonto}
          onChange={handleChange}
          placeholder="Ej: 150.000"
          className={inputClass}
          required
        />
        <p className="text-xs text-gray-500 mt-1">
          Actual: ${montoActual.toLocaleString("es-CL")}
        </p>
      </div>

      {error && (
        <div className="text-xs text-red-700 bg-red-50 border border-red-200 rounded p-2">
          {error}
        </div>
      )}

      <div className="flex gap-2 pt-1">
        <button
          type="button"
          onClick={onCancel}
          className="flex-1 border border-gray-300 text-gray-700 text-sm font-medium py-2 rounded hover:bg-white"
        >
          Cancelar
        </button>
        <button
          type="submit"
          disabled={loading || habitacionesLibres.length === 0}
          className="flex-1 bg-purple-600 text-white text-sm font-medium py-2 rounded hover:bg-purple-700 disabled:opacity-50"
        >
          {loading ? "Cambiando..." : "Cambiar habitación"}
        </button>
      </div>
    </form>
  );
}
