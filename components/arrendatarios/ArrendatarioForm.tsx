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
    primerPagoEstado: "completo" as "completo" | "parcial" | "pendiente",
    primerPagoMontoParcial: "",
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

    // Calcular primerPagoMonto según opción elegida
    let primerPagoMonto: number | null = null;
    if (form.primerPagoEstado === "completo") {
      primerPagoMonto = Number(form.monto);
    } else if (form.primerPagoEstado === "parcial") {
      const parcial = Number(form.primerPagoMontoParcial);
      if (!parcial || parcial <= 0) {
        setError("Indica el monto del abono parcial");
        setLoading(false);
        return;
      }
      primerPagoMonto = parcial;
    }

    try {
      const res = await fetch("/api/arrendatarios", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nombre: form.nombre,
          telefono: form.telefono,
          habitacion: Number(form.habitacion),
          fechaEntrada: form.fechaEntrada,
          fechaPagoOrig: Number(form.fechaPagoOrig),
          monto: Number(form.monto),
          primerPagoMonto,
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
          Inmutable — no se podrá cambiar después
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

      {/* Estado del primer mes */}
      <div className="border-t border-gray-200 pt-4">
        <label className={labelClass}>Estado del primer mes *</label>
        <p className="text-xs text-gray-500 mb-2">
          La práctica común es cobrar el mes al ingresar
        </p>
        <div className="space-y-2">
          <label className="flex items-start gap-2 p-3 border border-gray-300 rounded-lg cursor-pointer hover:bg-gray-50">
            <input
              type="radio"
              name="primerPagoEstado"
              value="completo"
              checked={form.primerPagoEstado === "completo"}
              onChange={handleChange}
              className="mt-0.5"
            />
            <div className="flex-1">
              <div className="font-medium text-sm">Pago completo recibido</div>
              <div className="text-xs text-gray-500 mt-0.5">
                {form.monto
                  ? `Se registrará un abono de $${Number(form.monto).toLocaleString("es-CL")}`
                  : "Se registrará el monto completo del primer mes"}
              </div>
            </div>
          </label>
          <label className="flex items-start gap-2 p-3 border border-gray-300 rounded-lg cursor-pointer hover:bg-gray-50">
            <input
              type="radio"
              name="primerPagoEstado"
              value="parcial"
              checked={form.primerPagoEstado === "parcial"}
              onChange={handleChange}
              className="mt-0.5"
            />
            <div className="flex-1">
              <div className="font-medium text-sm">Abono parcial recibido</div>
              {form.primerPagoEstado === "parcial" && (
                <div className="mt-2">
                  <input
                    name="primerPagoMontoParcial"
                    type="number"
                    value={form.primerPagoMontoParcial}
                    onChange={handleChange}
                    min={1}
                    placeholder="Monto del abono"
                    className={inputClass}
                  />
                </div>
              )}
            </div>
          </label>
          <label className="flex items-start gap-2 p-3 border border-gray-300 rounded-lg cursor-pointer hover:bg-gray-50">
            <input
              type="radio"
              name="primerPagoEstado"
              value="pendiente"
              checked={form.primerPagoEstado === "pendiente"}
              onChange={handleChange}
              className="mt-0.5"
            />
            <div className="flex-1">
              <div className="font-medium text-sm">Pendiente de pago</div>
              <div className="text-xs text-gray-500 mt-0.5">
                Sin abono registrado. Aparecerá en rojo en la grilla.
              </div>
            </div>
          </label>
        </div>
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
