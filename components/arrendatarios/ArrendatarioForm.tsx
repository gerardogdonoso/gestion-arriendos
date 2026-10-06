"use client";

// Formulario nuevo arrendatario
// BRD: PR-001, RN-001, RN-002, RN-015, CB-007 | SPEC §3.4

import { useState } from "react";
import { useRouter } from "next/navigation";
import { validarRut } from "@/lib/negocio/rut";
import { soloDigitos, formatearMonto, parseMonto, formatearRut, fechaHoyLocal } from "@/lib/negocio/formato";
import { mesesBackfill } from "@/lib/negocio/alta";
import { LIMITES } from "@/lib/validaciones/limites";
import { validarPrimerPago } from "@/lib/validaciones/alta";

type HabitacionLibre = { piso: number; habitacion: number };

const clp = (n: number) => `$${n.toLocaleString("es-CL")}`;

// D-01: meses posteriores a la entrada que se confirmarían automáticamente (registro histórico).
// Misma función que usa el servidor, para que el formulario y el API decidan igual.
function mesesPorBackfillDe(fechaEntrada: string, diaPago: number): number {
  if (!fechaEntrada) return 0;
  return mesesBackfill(new Date(fechaEntrada + "T12:00:00.000Z"), diaPago, new Date()).length;
}

type Props = {
  habitacionesLibres: HabitacionLibre[];
  habitacionPreseleccionada?: number;
  pisoPreseleccionado?: number;
};

export default function ArrendatarioForm({
  habitacionesLibres,
  habitacionPreseleccionada,
  pisoPreseleccionado,
}: Props) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [form, setForm] = useState({
    nombre: "",
    tipoIdentificacion: "rut" as "rut" | "pasaporte" | "dni",
    identificacion: "",
    direccion: "",
    telefono: "",
    nombreEmergencia: "",
    telefonoEmergencia: "",
    piso: pisoPreseleccionado?.toString() ?? "1",
    habitacion: habitacionPreseleccionada?.toString() ?? "",
    fechaEntrada: fechaHoyLocal(),
    fechaPagoOrig: new Date().getDate().toString(),
    monto: "",
    primerPagoEstado: "completo" as "completo" | "parcial",
    primerPagoMontoParcial: "",
  });

  const preseleccionado = !!(habitacionPreseleccionada && pisoPreseleccionado);

  // Habitaciones libres del piso seleccionado
  const habitacionesDelPiso = habitacionesLibres
    .filter((h) => h.piso === Number(form.piso))
    .map((h) => h.habitacion);
  const [rutError, setRutError] = useState<string | null>(null);

  // Primer mes (RN-015). En un registro histórico (D-01) solo cabe el pago completo.
  const montoMensual = parseMonto(form.monto);
  const mesesPorBackfill = mesesPorBackfillDe(form.fechaEntrada, Number(form.fechaPagoOrig));
  const esHistorico = mesesPorBackfill > 0;
  const recibidoParcial = parseMonto(form.primerPagoMontoParcial);
  const avisoParcial = (() => {
    if (!montoMensual) return { texto: "Primero indica el monto mensual", esError: false };
    if (!recibidoParcial) return { texto: `de ${clp(montoMensual)} — indica cuánto recibiste`, esError: false };
    const r = validarPrimerPago({ estado: "parcial", primerPagoMonto: recibidoParcial, monto: montoMensual, mesesPorBackfill });
    return r.valido
      ? { texto: `de ${clp(montoMensual)} → quedarán pendientes ${clp(montoMensual - recibidoParcial)}`, esError: false }
      : { texto: r.error, esError: true };
  })();

  function handleChange(
    e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>
  ) {
    const { name, value } = e.target;
    if (name === "fechaEntrada" && value) {
      const dia = new Date(value + "T12:00:00").getDate();
      // Si la fecha nueva convierte el alta en registro histórico, el parcial deja de ser opción.
      const historico = mesesPorBackfillDe(value, dia) > 0;
      setForm((prev) => ({
        ...prev,
        fechaEntrada: value,
        fechaPagoOrig: dia.toString(),
        ...(historico && { primerPagoEstado: "completo" as const, primerPagoMontoParcial: "" }),
      }));
    } else if (name === "piso") {
      setForm((prev) => ({ ...prev, piso: value, habitacion: "" }));
    } else if (name === "monto" || name === "primerPagoMontoParcial") {
      // Monto: formatea con separador de miles (150000 → 150.000)
      // Guard cliente: ignora teclas si excede el máximo permitido
      if (parseMonto(value) > LIMITES.MONTO_MAX) return;
      setForm((prev) => ({ ...prev, [name]: formatearMonto(value) }));
    } else if (name === "telefono" || name === "telefonoEmergencia") {
      // Teléfono: solo dígitos
      setForm((prev) => ({ ...prev, [name]: soloDigitos(value) }));
    } else if (name === "identificacion") {
      // RUT: auto-formatea con puntos y guion. Pasaporte/DNI: alfanumérico libre.
      const valFormat =
        form.tipoIdentificacion === "rut" ? formatearRut(value) : value;
      setForm((prev) => ({ ...prev, identificacion: valFormat }));
    } else {
      setForm((prev) => ({ ...prev, [name]: value }));
    }
    if (name === "identificacion" || name === "tipoIdentificacion") setRutError(null);
    setError(null);
  }

  function handleIdentificacionBlur() {
    if (form.tipoIdentificacion === "rut" && form.identificacion) {
      if (!validarRut(form.identificacion)) {
        setRutError("RUT inválido. Verifica el dígito verificador.");
      } else {
        setRutError(null);
      }
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);

    // Validar RUT si corresponde
    if (form.tipoIdentificacion === "rut" && !validarRut(form.identificacion)) {
      setError("RUT inválido. Verifica el dígito verificador.");
      setLoading(false);
      return;
    }

    // Dirección obligatoria solo para RUT chileno
    if (form.tipoIdentificacion === "rut" && !form.direccion.trim()) {
      setError("La dirección es obligatoria para arrendatarios con RUT chileno.");
      setLoading(false);
      return;
    }

    // Primer mes (RN-015): la misma validación que el servidor, con el mismo mensaje.
    const primerPago = validarPrimerPago({
      estado: form.primerPagoEstado,
      primerPagoMonto: form.primerPagoEstado === "parcial" ? recibidoParcial : montoMensual,
      monto: montoMensual,
      mesesPorBackfill,
    });
    if (!primerPago.valido) {
      setError(primerPago.error);
      setLoading(false);
      return;
    }

    try {
      const res = await fetch("/api/arrendatarios", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nombre: form.nombre,
          tipoIdentificacion: form.tipoIdentificacion,
          identificacion: form.identificacion,
          direccion: form.direccion,
          telefono: form.telefono,
          nombreEmergencia: form.nombreEmergencia || null,
          telefonoEmergencia: form.telefonoEmergencia || null,
          piso: Number(form.piso),
          habitacion: Number(form.habitacion),
          fechaEntrada: form.fechaEntrada,
          fechaPagoOrig: Number(form.fechaPagoOrig),
          monto: montoMensual,
          primerPagoEstado: primerPago.datos.estado,
          primerPagoMonto: primerPago.datos.monto,
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        setError(data.error ?? "Error al registrar arrendatario");
        return;
      }

      // Tras un abono parcial se abre la ficha: ahí se ve «$100.000 / $150.000» y el botón «+ Abono».
      router.push(primerPago.datos.estado === "parcial" ? `/arrendatarios/${data.data.id}` : "/");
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
          maxLength={100}
          value={form.nombre}
          onChange={handleChange}
          placeholder="Ej: Pedro Soto González"
          className={inputClass}
        />
      </div>

      {/* Tipo de identificación */}
      <div>
        <label htmlFor="tipoIdentificacion" className={labelClass}>
          Tipo de documento *
        </label>
        <select
          id="tipoIdentificacion"
          name="tipoIdentificacion"
          value={form.tipoIdentificacion}
          onChange={handleChange}
          className={inputClass}
        >
          <option value="rut">RUT chileno</option>
          <option value="pasaporte">Pasaporte</option>
          <option value="dni">DNI extranjero</option>
        </select>
      </div>

      {/* Número de identificación — obligatorio solo para RUT chileno */}
      <div>
        <label htmlFor="identificacion" className={labelClass}>
          {form.tipoIdentificacion === "rut" ? "RUT" : form.tipoIdentificacion === "pasaporte" ? "Número de pasaporte" : "Número de DNI"}
          {form.tipoIdentificacion === "rut" ? " *" : <span className="text-gray-400 font-normal"> (opcional)</span>}
        </label>
        <input
          id="identificacion"
          name="identificacion"
          type="text"
          required={form.tipoIdentificacion === "rut"}
          maxLength={20}
          value={form.identificacion}
          onChange={handleChange}
          onBlur={handleIdentificacionBlur}
          placeholder={form.tipoIdentificacion === "rut" ? "Ej: 12.345.678-9" : "Ej: A12345678"}
          className={`${inputClass} ${rutError ? "border-red-400 focus:ring-red-400" : ""}`}
        />
        {rutError && (
          <p className="text-xs text-red-600 mt-1">{rutError}</p>
        )}
      </div>

      {/* Dirección — obligatoria solo para RUT chileno */}
      <div>
        <label htmlFor="direccion" className={labelClass}>
          Dirección {form.tipoIdentificacion === "rut" ? "*" : <span className="text-gray-400 font-normal">(opcional)</span>}
        </label>
        <input
          id="direccion"
          name="direccion"
          type="text"
          required={form.tipoIdentificacion === "rut"}
          maxLength={200}
          value={form.direccion}
          onChange={handleChange}
          placeholder="Ej: Av. Providencia 1234, Depto 5B"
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
          inputMode="numeric"
          pattern="[0-9]*"
          required
          maxLength={15}
          value={form.telefono}
          onChange={handleChange}
          placeholder="Ej: 56912345678"
          className={inputClass}
        />
        <p className="text-xs text-gray-500 mt-1">
          Con código de país, sin espacios ni guiones
        </p>
      </div>

      {/* Contacto de emergencia (opcional) */}
      <div className="border-t border-gray-200 pt-4">
        <p className="text-sm font-medium text-gray-700 mb-2">
          Contacto de emergencia <span className="text-gray-400 font-normal">(opcional)</span>
        </p>
        <p className="text-xs text-gray-500 mb-3">
          Nombre y teléfono de un familiar o cercano al cual avisar en caso de emergencia.
        </p>
        <div className="space-y-3">
          <div>
            <label htmlFor="nombreEmergencia" className={labelClass}>
              Nombre del contacto
            </label>
            <input
              id="nombreEmergencia"
              name="nombreEmergencia"
              type="text"
              maxLength={100}
              value={form.nombreEmergencia}
              onChange={handleChange}
              placeholder="Ej: María Pérez (hermana)"
              className={inputClass}
            />
          </div>
          <div>
            <label htmlFor="telefonoEmergencia" className={labelClass}>
              Teléfono del contacto
            </label>
            <input
              id="telefonoEmergencia"
              name="telefonoEmergencia"
              type="tel"
              inputMode="numeric"
              pattern="[0-9]*"
              maxLength={15}
              value={form.telefonoEmergencia}
              onChange={handleChange}
              placeholder="Ej: 56912345678"
              className={inputClass}
            />
          </div>
        </div>
      </div>

      {/* Piso */}
      <div>
        <label className={labelClass}>Piso *</label>
        {preseleccionado ? (
          <div className="mt-1 px-3 py-2 bg-blue-50 border border-blue-200 rounded-lg text-sm font-semibold text-blue-800">
            Piso {form.piso} · Hab. {form.habitacion}
            <span className="text-xs font-normal text-blue-500 ml-2">(pre-seleccionado desde la grilla)</span>
          </div>
        ) : (
          <div className="flex gap-2 mt-1">
            {[{ value: "1", label: "Piso 1", sub: "Hab. 1–18" }, { value: "2", label: "Piso 2", sub: "Hab. 1–5" }].map((p) => (
              <label
                key={p.value}
                className={`flex-1 flex flex-col items-center py-3 rounded-xl border-2 cursor-pointer transition-colors ${
                  form.piso === p.value
                    ? "border-blue-600 bg-blue-50 text-blue-800"
                    : "border-gray-200 bg-white text-gray-600 hover:border-gray-300"
                }`}
              >
                <input
                  type="radio"
                  name="piso"
                  value={p.value}
                  checked={form.piso === p.value}
                  onChange={handleChange}
                  className="sr-only"
                />
                <span className="text-base font-bold">{p.label}</span>
                <span className="text-xs mt-0.5">{p.sub}</span>
              </label>
            ))}
          </div>
        )}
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
          disabled={preseleccionado}
          className={`${inputClass} ${preseleccionado ? "bg-gray-100 cursor-not-allowed" : ""}`}
        >
          <option value="">Seleccionar habitación</option>
          {habitacionesDelPiso.map((n) => (
            <option key={n} value={n}>
              Habitación {n}
            </option>
          ))}
        </select>
        {preseleccionado && (
          <p className="text-xs text-gray-500 mt-1">
            Habitación pre-seleccionada desde la grilla
          </p>
        )}
        {!preseleccionado && habitacionesDelPiso.length === 0 && (
          <p className="text-xs text-orange-600 mt-1">
            No hay habitaciones libres en este piso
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
          className={`${inputClass} appearance-none bg-white`}
        />
        <p className="text-xs text-gray-500 mt-1">
          Inmutable — no se podrá cambiar después
        </p>
      </div>

      {/* Día de pago — se deriva de la fecha de entrada */}
      <div>
        <label className={labelClass}>Día de pago del mes</label>
        <p className="text-sm font-medium text-gray-800 py-2">
          Día {form.fechaEntrada ? new Date(form.fechaEntrada + "T12:00:00").getDate() : "—"}
          <span className="text-xs text-gray-400 ml-2">(igual al día de entrada)</span>
        </p>
      </div>

      {/* Monto */}
      <div>
        <label htmlFor="monto" className={labelClass}>
          Monto mensual (CLP) *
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
      </div>

      {/* Estado del primer mes */}
      <div className="border-t border-gray-200 pt-4">
        {esHistorico && (
          <div className="bg-blue-50 border border-blue-200 rounded-lg p-3 mb-3 text-xs text-blue-800">
            Registro histórico: los meses entre la fecha de entrada y hoy se marcarán como pagados
            automáticamente. El primer mes se registra como pago completo.
          </div>
        )}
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
                  ? `Se registrará un abono de $${parseMonto(form.monto).toLocaleString("es-CL")}`
                  : "Se registrará el monto completo del primer mes"}
              </div>
            </div>
          </label>
          <label
            className={`flex items-start gap-2 p-3 border border-gray-300 rounded-lg ${
              esHistorico ? "opacity-50 cursor-not-allowed" : "cursor-pointer hover:bg-gray-50"
            }`}
          >
            <input
              type="radio"
              name="primerPagoEstado"
              value="parcial"
              checked={form.primerPagoEstado === "parcial"}
              onChange={handleChange}
              disabled={esHistorico}
              className="mt-0.5"
            />
            <div className="flex-1">
              <div className="font-medium text-sm">Abono parcial recibido</div>
              <div className="text-xs text-gray-500 mt-0.5">
                {esHistorico
                  ? "No disponible en un registro histórico"
                  : "El mes quedará sin confirmar; se cierra desde la ficha con «+ Abono» y «Pagar con créditos»"}
              </div>
            </div>
          </label>
        </div>

        {/* Monto recibido — fuera de la opción, con su propia etiqueta, para que no pase desapercibido */}
        {form.primerPagoEstado === "parcial" && !esHistorico && (
          <div className="mt-3">
            <label htmlFor="primerPagoMontoParcial" className={labelClass}>
              Monto recibido (CLP) *
            </label>
            <input
              id="primerPagoMontoParcial"
              name="primerPagoMontoParcial"
              type="text"
              inputMode="numeric"
              required
              maxLength={11}
              value={form.primerPagoMontoParcial}
              onChange={handleChange}
              placeholder="Ej: 100.000"
              className={`${inputClass} ${avisoParcial.esError ? "border-red-400 focus:ring-red-400" : ""}`}
            />
            <p className={`text-xs mt-1 ${avisoParcial.esError ? "text-red-600" : "text-gray-600"}`}>
              {avisoParcial.texto}
            </p>
          </div>
        )}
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
