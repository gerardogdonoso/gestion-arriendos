"use client";

// Formulario de registro de prórroga (por fecha completa)
// BRD: PR-003, PR-ALT-002, PR-ALT-003, RN-004, RN-005 | SPEC §3.6

import { useState, useMemo } from "react";
import { useRouter } from "next/navigation";
import {
  calcularDiasPenalizacion,
  calcularPenalizacion,
  proximaFechaDePagoDesdeAncla,
} from "@/lib/negocio/penalizacion";

type Props = {
  arrendatarioId: number;
  arrendatario: {
    nombre: string;
    fechaEntrada: string;
    fechaPagoOrig: number;
    monto: number;
  };
  // Ancla del calendario (RN-004) — fecha ISO YYYY-MM-DD (mediodía local al parsear)
  fechaAnclaISO: string;
  // Último vencimiento impago pasado (si existe) — para calcular multa correcta
  ultimoVencimientoImpagaISO?: string;
  onSuccess?: () => void;
  onCancel?: () => void;
};

function parseFechaLocal(iso: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!m) return null;
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12, 0, 0, 0);
}

export default function ProrrogaForm({
  arrendatarioId,
  arrendatario,
  fechaAnclaISO,
  ultimoVencimientoImpagaISO,
  onSuccess,
  onCancel,
}: Props) {
  const router = useRouter();
  const hoy = new Date();
  const hoyISO = `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, "0")}-${String(hoy.getDate()).padStart(2, "0")}`;

  const [form, setForm] = useState({
    tipo: "temporal" as "temporal" | "permanente",
    nuevaFechaPago: "",
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const ancla = useMemo(() => parseFechaLocal(fechaAnclaISO), [fechaAnclaISO]);
  const esperada = useMemo(
    () => (ancla ? proximaFechaDePagoDesdeAncla(ancla, hoy) : null),
    [ancla, hoy]
  );

  const ultimoVencimientoImpago = useMemo(
    () => (ultimoVencimientoImpagaISO ? parseFechaLocal(ultimoVencimientoImpagaISO) : null),
    [ultimoVencimientoImpagaISO]
  );

  // Preview de penalización (solo permanente)
  const penalizacionCalculada = useMemo(() => {
    if (form.tipo !== "permanente") return null;
    if (!form.nuevaFechaPago || !ancla || !esperada) return null;
    const fechaNueva = parseFechaLocal(form.nuevaFechaPago);
    if (!fechaNueva) return null;

    const dias = calcularDiasPenalizacion(ancla, fechaNueva, hoy, ultimoVencimientoImpago);
    const valor = dias > 0 ? Math.round(calcularPenalizacion(arrendatario.monto, dias)) : 0;

    return {
      esperada: esperada.toLocaleDateString("es-CL"),
      nueva: fechaNueva.toLocaleDateString("es-CL"),
      dias,
      diaria: arrendatario.monto / 30,
      total: valor,
    };
  }, [form.tipo, form.nuevaFechaPago, ancla, esperada, hoy, arrendatario.monto]);

  function handleChange(e: React.ChangeEvent<HTMLInputElement>) {
    setForm((prev) => ({ ...prev, [e.target.name]: e.target.value }));
    setError(null);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);

    try {
      const res = await fetch("/api/prorrogas", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          arrendatarioId,
          tipo: form.tipo,
          nuevaFechaPago: form.nuevaFechaPago,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Error al registrar prórroga");
        return;
      }
      if (onSuccess) onSuccess();
      else {
        router.push(`/arrendatarios/${arrendatarioId}`);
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

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {/* Tipo */}
      <div>
        <label className={labelClass}>Tipo de prórroga *</label>
        <div className="space-y-2">
          <label className="flex items-start gap-2 p-3 border border-gray-300 rounded-lg cursor-pointer hover:bg-gray-50">
            <input
              type="radio"
              name="tipo"
              value="temporal"
              checked={form.tipo === "temporal"}
              onChange={handleChange}
              className="mt-0.5"
            />
            <div className="flex-1">
              <div className="font-medium text-sm">Temporal (solo un mes)</div>
              <div className="text-xs text-gray-500 mt-0.5">
                Solo aplica al mes de la fecha elegida. Sin penalización.
              </div>
            </div>
          </label>
          <label className="flex items-start gap-2 p-3 border border-gray-300 rounded-lg cursor-pointer hover:bg-gray-50">
            <input
              type="radio"
              name="tipo"
              value="permanente"
              checked={form.tipo === "permanente"}
              onChange={handleChange}
              className="mt-0.5"
            />
            <div className="flex-1">
              <div className="font-medium text-sm">
                Permanente (nueva fecha estable)
              </div>
              <div className="text-xs text-gray-500 mt-0.5">
                Cambia la fecha de pago de forma permanente. Genera penalización
                solo si la nueva fecha queda DESPUÉS del próximo pago esperado.
              </div>
            </div>
          </label>
        </div>
      </div>

      {/* Fecha */}
      <div>
        <label htmlFor="nuevaFechaPago" className={labelClass}>
          Nueva fecha de pago *
        </label>
        <input
          id="nuevaFechaPago"
          name="nuevaFechaPago"
          type="date"
          required
          min={hoyISO}
          value={form.nuevaFechaPago}
          onChange={handleChange}
          className={`${inputClass} appearance-none bg-white`}
        />
        {esperada && (
          <p className="text-xs text-gray-500 mt-1">
            Próximo pago esperado:{" "}
            <span className="font-medium">{esperada.toLocaleDateString("es-CL")}</span>
          </p>
        )}
      </div>

      {/* Preview penalización */}
      {form.tipo === "permanente" && penalizacionCalculada && (
        <div
          className={`border rounded-lg p-3 ${
            penalizacionCalculada.dias > 0
              ? "bg-orange-50 border-orange-200"
              : "bg-green-50 border-green-200"
          }`}
        >
          <p
            className={`text-sm font-medium mb-2 ${
              penalizacionCalculada.dias > 0 ? "text-orange-800" : "text-green-800"
            }`}
          >
            {penalizacionCalculada.dias > 0
              ? "Penalización calculada"
              : "Sin multa — la nueva fecha es igual o anterior a la esperada"}
          </p>
          <div
            className={`space-y-1 text-xs ${
              penalizacionCalculada.dias > 0 ? "text-orange-700" : "text-green-700"
            }`}
          >
            <div className="flex justify-between">
              <span>Próximo pago esperado:</span>
              <span className="font-mono">{penalizacionCalculada.esperada}</span>
            </div>
            <div className="flex justify-between">
              <span>Nueva fecha de pago:</span>
              <span className="font-mono">{penalizacionCalculada.nueva}</span>
            </div>
            <div className="flex justify-between">
              <span>Días de atraso:</span>
              <span className="font-mono">{penalizacionCalculada.dias} días</span>
            </div>
            {penalizacionCalculada.dias > 0 && (
              <>
                <div className="flex justify-between">
                  <span>Penalización diaria (monto÷30):</span>
                  <span className="font-mono">
                    ${Math.round(penalizacionCalculada.diaria).toLocaleString("es-CL")}
                  </span>
                </div>
                <div className="flex justify-between font-bold pt-1 border-t border-orange-300">
                  <span>Total a cobrar:</span>
                  <span className="font-mono">
                    ${penalizacionCalculada.total.toLocaleString("es-CL")}
                  </span>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {error && (
        <div className="bg-red-50 border border-red-200 rounded-lg px-3 py-2 text-sm text-red-700">
          {error}
        </div>
      )}

      <div className="flex gap-3 pt-1">
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            className="flex-1 border border-gray-300 text-gray-700 rounded-lg py-2.5 text-sm font-medium hover:bg-gray-50"
          >
            Cancelar
          </button>
        )}
        <button
          type="submit"
          disabled={loading || !form.nuevaFechaPago}
          className="flex-1 bg-blue-600 text-white rounded-lg py-2.5 text-sm font-medium hover:bg-blue-700 disabled:opacity-50"
        >
          {loading ? "Registrando..." : "Registrar prórroga"}
        </button>
      </div>
    </form>
  );
}
