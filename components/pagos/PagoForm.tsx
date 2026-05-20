"use client";

// Formulario de registro de abono
// BRD: PR-002, PR-ALT-001, RN-011, RN-012 | SPEC §3.5

import { useState } from "react";
import { useRouter } from "next/navigation";
import { soloDigitos, formatearMonto, parseMonto } from "@/lib/negocio/formato";
import { LIMITES } from "@/lib/validaciones/limites";

type Props = {
  arrendatarioId: number;
  montoEsperado: number;
  totalAbonado: number;
  mesActual: number;
  anioActual: number;
  onSuccess?: () => void;
  onCancel?: () => void;
};

const MESES = [
  "", "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
  "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre",
];

export default function PagoForm({
  arrendatarioId,
  montoEsperado,
  totalAbonado,
  mesActual,
  anioActual,
  onSuccess,
  onCancel,
}: Props) {
  const router = useRouter();
  const pendiente = Math.max(0, montoEsperado - totalAbonado);

  const [form, setForm] = useState({
    mes: mesActual.toString(),
    anio: anioActual.toString(),
    monto: pendiente > 0 ? formatearMonto(pendiente) : "",
    fechaAbono: new Date().toISOString().split("T")[0],
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [warning, setWarning] = useState<string | null>(null);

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

    // Warning si el monto supera lo pendiente
    if (name === "monto" && parseMonto(value) > pendiente && pendiente > 0) {
      setWarning(`El monto supera lo pendiente ($${pendiente.toLocaleString("es-CL")}). Se registrará igual.`);
    } else {
      setWarning(null);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);

    try {
      const res = await fetch("/api/pagos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          arrendatarioId,
          mes: Number(form.mes),
          anio: Number(form.anio),
          monto: parseMonto(form.monto),
          fechaAbono: form.fechaAbono,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Error al registrar pago");
        return;
      }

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

  const inputClass =
    "w-full border border-gray-300 rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500";
  const labelClass = "block text-sm font-medium text-gray-700 mb-1";

  // Si el año seleccionado es anterior al actual, mostrar los 12 meses;
  // si es el año actual, solo hasta el mes actual.
  const anioSeleccionado = Number(form.anio);
  const mesesDisponibles = Array.from(
    { length: anioSeleccionado < anioActual ? 12 : mesActual },
    (_, i) => i + 1
  );

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {/* Resumen */}
      <div className="bg-gray-50 rounded-lg p-3 text-sm">
        <div className="flex justify-between">
          <span className="text-gray-600">Esperado</span>
          <span className="font-medium">${montoEsperado.toLocaleString("es-CL")}</span>
        </div>
        <div className="flex justify-between">
          <span className="text-gray-600">Abonado</span>
          <span className="font-medium text-green-700">${totalAbonado.toLocaleString("es-CL")}</span>
        </div>
        <div className="flex justify-between border-t border-gray-200 mt-1 pt-1">
          <span className="text-gray-700 font-medium">Pendiente</span>
          <span className="font-bold text-red-600">${pendiente.toLocaleString("es-CL")}</span>
        </div>
      </div>

      {/* Mes */}
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label htmlFor="mes" className={labelClass}>Mes *</label>
          <select id="mes" name="mes" value={form.mes} onChange={handleChange} className={inputClass} required>
            {mesesDisponibles.map((m) => (
              <option key={m} value={m}>{MESES[m]}</option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="anio" className={labelClass}>Año *</label>
          <input
            id="anio" name="anio" type="text"
            inputMode="numeric" maxLength={4}
            value={form.anio} onChange={handleChange}
            className={inputClass} required
          />
        </div>
      </div>

      {/* Monto */}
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

      {/* Fecha */}
      <div>
        <label htmlFor="fechaAbono" className={labelClass}>Fecha del abono *</label>
        <input
          id="fechaAbono" name="fechaAbono" type="date"
          value={form.fechaAbono} onChange={handleChange}
          max={new Date().toISOString().split("T")[0]}
          className={inputClass} required
        />
        <p className="text-xs text-gray-500 mt-1">Permite fechas retroactivas</p>
      </div>

      {warning && (
        <div className="bg-yellow-50 border border-yellow-200 rounded-lg px-3 py-2 text-xs text-yellow-700">
          {warning}
        </div>
      )}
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
