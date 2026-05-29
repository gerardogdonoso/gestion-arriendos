"use client";

// Historial de abonos recibidos — lista cronológica, sin referencia a mes

import { useState } from "react";
import AbonoItem from "./AbonoItem";

type AbonoEntry = {
  id: number;
  monto: number;
  fechaAbono: string;
};

const LIMITE = 5;

export default function HistorialPagosLista({ abonos }: { abonos: AbonoEntry[] }) {
  const [expandido, setExpandido] = useState(false);

  if (abonos.length === 0) {
    return <p className="text-sm text-gray-400 italic">Sin abonos registrados</p>;
  }

  const visibles = expandido ? abonos : abonos.slice(0, LIMITE);
  const ocultos = abonos.length - LIMITE;

  return (
    <div className="space-y-1">
      {visibles.map((abono) => (
        <AbonoItem key={abono.id} abono={abono} />
      ))}
      {abonos.length > LIMITE && (
        <button
          onClick={() => setExpandido(!expandido)}
          className="w-full text-sm font-medium text-blue-600 hover:text-blue-700 py-2"
        >
          {expandido
            ? "Ver menos"
            : `Ver más (${ocultos} abono${ocultos === 1 ? "" : "s"} adicional${ocultos === 1 ? "" : "es"})`}
        </button>
      )}
    </div>
  );
}
