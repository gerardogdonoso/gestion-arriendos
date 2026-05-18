"use client";

// Botón toggle que muestra/oculta el formulario de cambio de habitación
// BRD: PR-ALT-004 | SPEC §2.3

import { useState } from "react";
import CambioHabitacionForm from "./CambioHabitacionForm";

type Props = {
  arrendatarioId: number;
  pisoActual: number;
  habitacionActual: number;
  montoActual: number;
  habitacionesLibres: { piso: number; habitacion: number }[];
};

export default function CambioHabitacionButton(props: Props) {
  const [abierto, setAbierto] = useState(false);

  if (abierto) {
    return (
      <CambioHabitacionForm
        {...props}
        onCancel={() => setAbierto(false)}
        onSuccess={() => setAbierto(false)}
      />
    );
  }

  return (
    <button
      onClick={() => setAbierto(true)}
      className="w-full border border-purple-300 text-purple-700 text-sm font-medium py-2.5 rounded-lg hover:bg-purple-50 transition-colors"
    >
      Cambiar habitación
    </button>
  );
}
