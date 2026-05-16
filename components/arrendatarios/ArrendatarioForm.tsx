"use client";

// Formulario nuevo arrendatario
// BRD: PR-001, RN-001, RN-002, CB-007 | SPEC §3.4

import { useState } from "react";
import { useRouter } from "next/navigation";

type Props = {
  habitacionesLibres: number[];
  habitacionPreseleccionada?: number;
};

export default function ArrendatarioForm({
  habitacionesLibres,
  habitacionPreseleccionada,
}: Props) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [form, setForm] = useState({
    nombre: "",
    telefono: "",
    habitacion: habitacionPreseleccionada?.toString() ?? "",
    fechaEntrada: new Date().toISOString().split("T")[0],
    fechaPagoOrig: "",
    monto: "",
  });

  function handleChange(
    e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>
  ) {
    setForm((prev) => ({ ...prev, [e.target.name]: e.target.value }));
    setError(null);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);

    try {
      const res = await fetch("/api/arrendatarios", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          habitacion: Number(form.habitacion),
          fechaPagoOrig: Number(form.fechaPagoOrig),
          monto: Number(form.monto),
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        setError(data.error ?? "Error al registrar arrendatario");
        return;
      }

      router.push("/");
      router.refresh();
    } catch {
      setError("Error de conexión. Intenta de nuevo.");
    } finally {
      setLoading(false);
    }
  }

  const inputClass =
    "w-full border border-gray-300 rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent";
  const labelClass = "block text-sm font-medium text-gray-700 mb-1";

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {/* Nombre */}
      <div>
        <label htmlFor="nombre" className={labelClass}>
          Nombre completo *
        </label>
        <input
          id="nombre"
          name="nombre"
          type="text"
          required
          minLength={2}
          value={form.nombre}
          onChange={handleChange}
          placeholder="Ej: Pedro Soto González"
          className={inputClass}
        />
      </div>

      {/* Teléfono */}
      <div>
        <label htmlFor="telefono" className={labelClass}>
          Teléfono WhatsApp *
        </label>
        <input
          id="telefono"
          name="telefono"
          type="tel"
          required
          value={form.telefono}
          onChange={handleChange}
          placeholder="Ej: 56912345678"
          className={inputClass}
        />
        <p className="text-xs text-gray-500 mt-1">
          Con código de país, sin espacios ni guiones
        </p>
      </div>

      {/* Habitación */}
      <div>
        <label htmlFor="habitacion" className={labelClass}>
          Habitación *
        </label>
        <select
          id="habitacion"
          name="habitacion"
          required
          value={form.habitacion}
          onChange={handleChange}
          disabled={!!habitacionPreseleccionada}
          className={`${inputClass} ${habitacionPreseleccionada ? "bg-gray-100 cursor-not-allowed" : ""}`}
        >
          <option value="">Seleccionar habitación</option>
          {habitacionesLibres.map((n) => (
            <option key={n} value={n}>
              Habitación {n}
            </option>
          ))}
        </select>
        {habitacionPreseleccionada && (
          <p className="text-xs text-gray-500 mt-1">
            Habitación pre-seleccionada desde la grilla
          </p>
        )}
      </div>

      {/* Fecha de entrada */}
      <div>
        <label htmlFor="fechaEntrada" className={labelClass}>
          Fecha de entrada *
        </label>
        <input
          id="fechaEntrada"
          name="fechaEntrada"
          type="date"
          required
          value={form.fechaEntrada}
          onChange={handleChange}
          max={new Date().toISOString().split("T")[0]}
          className={inputClass}
        />
        <p className="text-xs text-gray-500 mt-1">
          Inmutable — no se podrá cambiar después (RN-002)
        </p>
      </div>

      {/* Día de pago */}
      <div>
        <label htmlFor="fechaPagoOrig" className={labelClass}>
          Día de pago del mes *
        </label>
        <input
          id="fechaPagoOrig"
          name="fechaPagoOrig"
          type="number"
          required
          min={1}
          max={28}
          value={form.fechaPagoOrig}
          onChange={handleChange}
          placeholder="Ej: 5"
          className={inputClass}
        />
        <p className="text-xs text-gray-500 mt-1">Entre 1 y 28</p>
      </div>

      {/* Monto */}
      <div>
        <label htmlFor="monto" className={labelClass}>
          Monto mensual (CLP) *
        </label>
        <input
          id="monto"
          name="monto"
          type="number"
          required
          min={1}
          value={form.monto}
          onChange={handleChange}
          placeholder="Ej: 150000"
          className={inputClass}
        />
      </div>

      {/* Error */}
      {error && (
        <div className="bg-red-50 border border-red-200 rounded-lg px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* Botones */}
      <div className="flex gap-3 pt-2">
        <button
          type="button"
          onClick={() => router.back()}
          className="flex-1 border border-gray-300 text-gray-700 rounded-lg py-2.5 text-sm font-medium hover:bg-gray-50 transition-colors"
        >
          Cancelar
        </button>
        <button
          type="submit"
          disabled={loading}
          className="flex-1 bg-blue-600 text-white rounded-lg py-2.5 text-sm font-medium hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
        >
          {loading ? "Registrando..." : "Registrar arrendatario"}
        </button>
      </div>
    </form>
  );
}
