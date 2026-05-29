"use client";

// Ítem de abono individual con botón editar inline (RN-013: solo editar, no eliminar)

import { useState } from "react";
import EditarAbonoForm from "./EditarAbonoForm";

type Props = {
  abono: {
    id: number;
    monto: number;
    fechaAbono: string;
  };
};

export default function AbonoItem({ abono }: Props) {
  const [editando, setEditando] = useState(false);

  if (editando) {
    return (
      <EditarAbonoForm
        abono={abono}
        onCancel={() => setEditando(false)}
        onSuccess={() => setEditando(false)}
      />
    );
  }

  return (
    <div className="flex justify-between items-center text-xs text-gray-500 pl-2">
      <span>{new Date(abono.fechaAbono).toLocaleDateString("es-CL")}</span>
      <div className="flex items-center gap-2">
        <span>${abono.monto.toLocaleString("es-CL")}</span>
        <button
          onClick={() => setEditando(true)}
          className="text-blue-600 hover:text-blue-800 active:text-blue-900 px-1.5 py-0.5 text-sm leading-none rounded hover:bg-blue-50"
          aria-label="Editar abono"
        >
          ✎
        </button>
      </div>
    </div>
  );
}
