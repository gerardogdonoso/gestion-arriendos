"use client";

// Formulario para editar datos personales de un arrendatario existente.
// Solo edita: nombre, identificación, dirección, teléfono, contacto de emergencia.
// Habitación / monto / fechas se gestionan desde otros flujos.

import { useState } from "react";
import { useRouter } from "next/navigation";
import { validarRut } from "@/lib/negocio/rut";
import { soloDigitos, formatearRut } from "@/lib/negocio/formato";

type Props = {
  arrendatario: {
    id: number;
    nombre: string;
    tipoIdentificacion: string | null;
    identificacion: string | null;
    direccion: string | null;
    telefono: string;
    nombreEmergencia: string | null;
    telefonoEmergencia: string | null;
  };
};

export default function EditarDatosPersonalesForm({ arrendatario }: Props) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [rutError, setRutError] = useState<string | null>(null);

  const [form, setForm] = useState({
    nombre: arrendatario.nombre,
    tipoIdentificacion: (arrendatario.tipoIdentificacion ?? "rut") as
      | "rut"
      | "pasaporte"
      | "dni",
    identificacion: arrendatario.identificacion ?? "",
    direccion: arrendatario.direccion ?? "",
    telefono: arrendatario.telefono,
    nombreEmergencia: arrendatario.nombreEmergencia ?? "",
    telefonoEmergencia: arrendatario.telefonoEmergencia ?? "",
  });

  function handleChange(
    e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>
  ) {
    const { name, value } = e.target;
    if (name === "telefono" || name === "telefonoEmergencia") {
      setForm((prev) => ({ ...prev, [name]: soloDigitos(value) }));
    } else if (name === "identificacion") {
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

    if (form.tipoIdentificacion === "rut") {
      if (!form.identificacion.trim()) {
        setError("El RUT es obligatorio para arrendatarios chilenos.");
        setLoading(false);
        return;
      }
      if (!validarRut(form.identificacion)) {
        setError("RUT inválido. Verifica el dígito verificador.");
        setLoading(false);
        return;
      }
      if (!form.direccion.trim()) {
        setError("La dirección es obligatoria para arrendatarios con RUT chileno.");
        setLoading(false);
        return;
      }
    }

    try {
      const res = await fetch(`/api/arrendatarios/${arrendatario.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nombre: form.nombre,
          tipoIdentificacion: form.tipoIdentificacion,
          identificacion: form.identificacion || null,
          direccion: form.direccion || null,
          telefono: form.telefono,
          nombreEmergencia: form.nombreEmergencia || null,
          telefonoEmergencia: form.telefonoEmergencia || null,
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        setError(data.error ?? "Error al actualizar arrendatario");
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

      {/* Número de identificación — obligatorio solo para RUT */}
      <div>
        <label htmlFor="identificacion" className={labelClass}>
          {form.tipoIdentificacion === "rut"
            ? "RUT"
            : form.tipoIdentificacion === "pasaporte"
            ? "Número de pasaporte"
            : "Número de DNI"}
          {form.tipoIdentificacion === "rut" ? " *" : (
            <span className="text-gray-400 font-normal"> (opcional)</span>
          )}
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
        {rutError && <p className="text-xs text-red-600 mt-1">{rutError}</p>}
      </div>

      {/* Dirección — obligatoria solo para RUT */}
      <div>
        <label htmlFor="direccion" className={labelClass}>
          Dirección {form.tipoIdentificacion === "rut" ? "*" : (
            <span className="text-gray-400 font-normal">(opcional)</span>
          )}
        </label>
        <input
          id="direccion"
          name="direccion"
          type="text"
          required={form.tipoIdentificacion === "rut"}
          maxLength={200}
          value={form.direccion}
          onChange={handleChange}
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
          className={inputClass}
        />
        <p className="text-xs text-gray-500 mt-1">
          Con código de país, sin espacios ni guiones
        </p>
      </div>

      {/* Contacto de emergencia */}
      <div className="border-t border-gray-200 pt-4">
        <p className="text-sm font-medium text-gray-700 mb-2">
          Contacto de emergencia <span className="text-gray-400 font-normal">(opcional)</span>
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
