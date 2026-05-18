"use client";

// Lista de historial de pagos colapsable: muestra los 3 meses más recientes
// por defecto, con botón "Ver más" para expandir el resto.

import { useState } from "react";
import SemaforoEstado from "./SemaforoEstado";
import AbonoItem from "./AbonoItem";
import type { EstadoPago } from "@/types";

type EntryHistorial = {
  mes: number;
  anio: number;
  total: number;
  estadoPago: EstadoPago;
  abonos: { id: number; monto: number; fechaAbono: string }[];
};

const MESES = [
  "", "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
  "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre",
];

const LIMITE = 3;

export default function HistorialPagosLista({
  entries,
}: {
  entries: EntryHistorial[];
}) {
  const [expandido, setExpandido] = useState(false);
  const hayMas = entries.length > LIMITE;
  const visibles = expandido ? entries : entries.slice(0, LIMITE);
  const ocultos = entries.length - LIMITE;

  if (entries.length === 0) {
    return <p className="text-sm text-gray-400 italic">Sin pagos registrados</p>;
  }

  return (
    <div className="space-y-3">
      {visibles.map((entry) => (
        <div
          key={`${entry.anio}-${entry.mes}`}
          className="border-b border-gray-100 last:border-0 pb-3 last:pb-0"
        >
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-sm font-medium text-gray-800">
              {MESES[entry.mes]} {entry.anio}
            </span>
            <div className="flex items-center gap-2">
              <span className="text-sm text-gray-600">
                ${entry.total.toLocaleString("es-CL")}
              </span>
              <SemaforoEstado estado={entry.estadoPago} size="sm" />
            </div>
          </div>
          <div className="space-y-1">
            {entry.abonos.map((abono) => (
              <AbonoItem
                key={abono.id}
                pago={{
                  id: abono.id,
                  monto: abono.monto,
                  fechaAbono: abono.fechaAbono,
                  mes: entry.mes,
                  anio: entry.anio,
                }}
              />
            ))}
          </div>
        </div>
      ))}

      {hayMas && (
        <button
          onClick={() => setExpandido(!expandido)}
          className="w-full text-sm font-medium text-blue-600 hover:text-blue-700 py-2"
        >
          {expandido
            ? "Ver menos"
            : `Ver más (${ocultos} ${ocultos === 1 ? "mes" : "meses"} adicional${ocultos === 1 ? "" : "es"})`}
        </button>
      )}
    </div>
  );
}
