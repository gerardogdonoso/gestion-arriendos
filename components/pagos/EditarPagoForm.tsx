"use client";

// Formulario para editar un abono existente (RN-013: solo editar, no eliminar)
// BRD: PR-002, RN-013 | SPEC §3.5 (variante editar)

import { useState } from "react";
import { useRouter } from "next/navigation";
import { soloDigitos, formatearMonto, parseMonto } from "@/lib/negocio/formato";
import { LIMITES } from "@/lib/validaciones/limites";

type Props = {
  pago: {
    id: number;
    monto: number;
    fechaAbono: string;
    mes: number;
    anio: number;
  };
  onCancel: () => void;
  onSuccess: () => void;
};

const MESES = [
  "", "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
  "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre",
];

export default function EditarPagoForm({ pago, onCancel, onSuccess }: Props) {
  const router = useRouter();
  const hoy = new Date();
  const mesActual = hoy.getMonth() + 1;
  const anioActual = hoy.getFullYear();

  const [form, setForm] = useState({
    monto: formatearMonto(pago.monto),
    fechaAbono: pago.fechaAbono.split("T")[0],
    mes: pago.mes.toString(),
    anio: pago.anio.toString(),
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function handleChange(e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) {
    const { name, value } = e.target;
    let nuevoValor = value;
    if (name === "monto") {
      if (parseMonto(value) > LIMITES.MONTO_MAX) return;
      nuevoValor = formatearMonto(value);
    } else if (name === "anio") {
      nuevoValor = soloDigitos(value);
    }
    setForm((prev) => ({ ...prev, [name]: nuevoValor }));
    setError(null);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/pagos/${pago.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          monto: parseMonto(form.monto),
          fechaAbono: form.fechaAbono,
          mes: Number(form.mes),
          anio: Number(form.anio),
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

  const inputClass =
    "w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500";
  const labelClass = "block text-xs font-medium text-gray-700 mb-1";

  // RN-011 (extendida): permite anticipos hasta 12 meses adelante.
  // Año pasado o actual → los 12 meses. Año siguiente → hasta mesActual.
  const anioSel = Number(form.anio);
  const mesesDisponibles =
    anioSel <= anioActual
      ? Array.from({ length: 12 }, (_, i) => i + 1)
      : anioSel === anioActual + 1
      ? Array.from({ length: mesActual }, (_, i) => i + 1)
      : [];

  return (
    <form onSubmit={handleSubmit} className="bg-blue-50 border border-blue-200 rounded-lg p-3 mt-2 space-y-3">
      <div className="text-xs font-medium text-blue-800 mb-1">Editando abono #{pago.id}</div>

      <div className="grid grid-cols-2 gap-2">
        <div>
          <label className={labelClass}>Mes</label>
          <select name="mes" value={form.mes} onChange={handleChange} className={inputClass}>
            {mesesDisponibles.map((m) => (
              <option key={m} value={m}>{MESES[m]}</option>
            ))}
          </select>
        </div>
        <div>
          <label className={labelClass}>Año</label>
          <input name="anio" type="text" inputMode="numeric" maxLength={4}
            value={form.anio} onChange={handleChange}
            className={inputClass} />
        </div>
      </div>

      <div>
        <label className={labelClass}>Monto</label>
        <input name="monto" type="text" inputMode="numeric" maxLength={11}
          value={form.monto} onChange={handleChange}
          placeholder="Ej: 150.000" className={inputClass} required />
      </div>

      <div>
        <label className={labelClass}>Fecha</label>
        <input name="fechaAbono" type="date" value={form.fechaAbono} onChange={handleChange}
          max={hoy.toISOString().split("T")[0]} className={inputClass} required />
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
