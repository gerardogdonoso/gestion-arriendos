"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import EditarAbonoForm from "./EditarAbonoForm";

type Props = {
  abono: {
    id: number;
    monto: number;
    fechaAbono: string;
  };
};

export default function AbonoItem({ abono }: Props) {
  const router = useRouter();
  const [editando, setEditando] = useState(false);
  const [confirmando, setConfirmando] = useState(false);
  const [eliminando, setEliminando] = useState(false);

  async function handleEliminar() {
    setEliminando(true);
    try {
      const res = await fetch(`/api/abonos/${abono.id}`, { method: "DELETE" });
      if (res.ok) router.refresh();
    } finally {
      setEliminando(false);
      setConfirmando(false);
    }
  }

  if (editando) {
    return (
      <EditarAbonoForm
        abono={abono}
        onCancel={() => setEditando(false)}
        onSuccess={() => { setEditando(false); router.refresh(); }}
      />
    );
  }

  if (confirmando) {
    return (
      <div className="flex items-center justify-between bg-red-50 border border-red-200 rounded-lg px-3 py-2 text-xs">
        <span className="text-red-700 font-medium">¿Eliminar ${abono.monto.toLocaleString("es-CL")}?</span>
        <div className="flex gap-2">
          <button
            onClick={() => setConfirmando(false)}
            className="text-gray-600 hover:text-gray-800 px-2 py-1 rounded hover:bg-gray-100"
          >
            Cancelar
          </button>
          <button
            onClick={handleEliminar}
            disabled={eliminando}
            className="text-white bg-red-600 hover:bg-red-700 px-2 py-1 rounded disabled:opacity-50"
          >
            {eliminando ? "..." : "Eliminar"}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex justify-between items-center text-xs text-gray-500 pl-2">
      {/* fechaAbono se guarda como fecha a medianoche UTC: se muestra en UTC para que en Chile no aparezca un día antes */}
      <span>{new Date(abono.fechaAbono).toLocaleDateString("es-CL", { timeZone: "UTC" })}</span>
      <div className="flex items-center gap-1">
        <span>${abono.monto.toLocaleString("es-CL")}</span>
        <button
          onClick={() => setEditando(true)}
          className="text-blue-600 hover:text-blue-800 px-1.5 py-0.5 text-sm leading-none rounded hover:bg-blue-50"
          aria-label="Editar abono"
        >
          ✎
        </button>
        <button
          onClick={() => setConfirmando(true)}
          className="text-red-400 hover:text-red-600 px-1.5 py-0.5 text-sm leading-none rounded hover:bg-red-50"
          aria-label="Eliminar abono"
        >
          ✕
        </button>
      </div>
    </div>
  );
}
