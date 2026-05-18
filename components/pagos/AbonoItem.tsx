"use client";

// Ítem de abono individual con botón "Editar" que abre formulario inline
// BRD: RN-013 (solo editar, no eliminar) | SPEC §2.3

import { useState } from "react";
import EditarPagoForm from "./EditarPagoForm";

type Props = {
  pago: {
    id: number;
    monto: number;
    fechaAbono: string;
    mes: number;
    anio: number;
  };
};

export default function AbonoItem({ pago }: Props) {
  const [editando, setEditando] = useState(false);

  if (editando) {
    return (
      <EditarPagoForm
        pago={pago}
        onCancel={() => setEditando(false)}
        onSuccess={() => setEditando(false)}
      />
    );
  }

  return (
    <div className="flex justify-between items-center text-xs text-gray-500 pl-2 group">
      <span>{new Date(pago.fechaAbono).toLocaleDateString("es-CL")}</span>
      <div className="flex items-center gap-2">
        <span>${pago.monto.toLocaleString("es-CL")}</span>
        <button
          onClick={() => setEditando(true)}
          className="text-blue-600 hover:text-blue-800 opacity-0 group-hover:opacity-100 transition-opacity text-xs"
          aria-label="Editar abono"
        >
          ✎
        </button>
      </div>
    </div>
  );
}
