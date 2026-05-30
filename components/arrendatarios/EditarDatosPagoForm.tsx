"use client";

// Formulario para editar datos de pago de un arrendatario existente.
// Edita: monto mensual, fecha de entrada, día de pago.
// La habitación se cambia desde el botón "Cambiar habitación" (flujo aparte).

import { useState } from "react";
import { useRouter } from "next/navigation";
import { soloDigitos, formatearMonto, parseMonto } from "@/lib/negocio/formato";
import { LIMITES } from "@/lib/validaciones/limites";

type Props = {
  arrendatario: {
    id: number;
    monto: number;
    fechaEntrada: string; // ISO
    fechaPagoOrig: number;
  };
};

export default function EditarDatosPagoForm({ arrendatario }: Props) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fechaEntradaInicial = arrendatario.fechaEntrada.split("T")[0];

  const [form, setForm] = useState({
    monto: formatearMonto(arrendatario.monto),
    fechaEntrada: fechaEntradaInicial,
    fechaPagoOrig: arrendatario.fechaPagoOrig.toString(),
  });

  function handleChange(e: React.ChangeEvent<HTMLInputElement>) {
    const { name, value } = e.target;
    if (name === "monto") {
      if (parseMonto(value) > LIMITES.MONTO_MAX) return;
      setForm((prev) => ({ ...prev, monto: formatearMonto(value) }));
    } else if (name === "fechaPagoOrig") {
      setForm((prev) => ({ ...prev, fechaPagoOrig: soloDigitos(value) }));
    } else {
      setForm((prev) => ({ ...prev, [name]: value }));
    }
    setError(null);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);

    const montoNum = parseMonto(form.monto);
    if (!montoNum || montoNum <= 0) {
      setError("El monto debe ser mayor a 0.");
      setLoading(false);
      return;
    }

    const diaPago = Number(form.fechaPagoOrig);
    if (!diaPago || diaPago < 1 || diaPago > 31) {
      setError("El día de pago debe estar entre 1 y 31.");
      setLoading(false);
      return;
    }

    try {
      const res = await fetch(`/api/arrendatarios/${arrendatario.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          monto: montoNum,
          fechaEntrada: form.fechaEntrada,
          fechaPagoOrig: diaPago,
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        setError(data.error ?? "Error al actualizar datos de pago");
        return;
      }

      router.push(`/arrendatarios/${arrendatario.id}`);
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
      {/* Monto mensual */}
      <div>
        <label htmlFor="monto" className={labelClass}>
          Monto mensual *
        </label>
        <input
          id="monto"
          name="monto"
          type="text"
          inputMode="numeric"
          required
          maxLength={11}
          value={form.monto}
          onChange={handleChange}
          placeholder="Ej: 150.000"
          className={inputClass}
        />
        <p className="text-xs text-gray-500 mt-1">
          El cambio aplica para los próximos meses. Los pagos ya registrados conservan su monto original.
        </p>
      </div>

      {/* Día de pago */}
      <div>
        <label htmlFor="fechaPagoOrig" className={labelClass}>
          Día de pago *
        </label>
        <input
          id="fechaPagoOrig"
          name="fechaPagoOrig"
          type="text"
          inputMode="numeric"
          required
          maxLength={2}
          value={form.fechaPagoOrig}
          onChange={handleChange}
          className={inputClass}
        />
        <p className="text-xs text-gray-500 mt-1">
          Día del mes en que se cobra (1 a 31). Para prórrogas usa el botón &quot;Prórroga&quot;.
        </p>
      </div>

      {/* Fecha de entrada */}
      <div>
        <label htmlFor="fechaEntrada" className={labelClass}>
          Fecha de entrada
        </label>
        <input
          id="fechaEntrada"
          name="fechaEntrada"
          type="date"
          value={form.fechaEntrada}
          onChange={handleChange}
          className={`${inputClass} appearance-none bg-white`}
        />
        <p className="text-xs text-amber-700 mt-1">
          ⚠️ Cambiar la fecha de entrada puede afectar cálculos históricos. Úsalo solo para corregir errores de registro.
        </p>
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 rounded-lg px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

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
          className="flex-1 bg-blue-600 text-white rounded-lg py-2.5 text-sm font-medium hover:bg-blue-700 disabled:opacity-50 transition-colors"
        >
          {loading ? "Guardando..." : "Guardar cambios"}
        </button>
      </div>
    </form>
  );
}
