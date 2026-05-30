"use client";

// Lista de pagos mensuales confirmados: muestra 2 por defecto, "Ver más" para el resto

import { useState } from "react";

const MESES = [
  "", "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
  "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre",
];

const LIMITE = 2;

type PagoConfirmado = {
  id: number;
  mes: number;
  anio: number;
  monto: number;
  fechaPago: string;
};

export default function PagosConfirmadosLista({ pagos }: { pagos: PagoConfirmado[] }) {
  const [expandido, setExpandido] = useState(false);

  if (pagos.length === 0) return null;

  const visibles = expandido ? pagos : pagos.slice(0, LIMITE);
  const ocultos = pagos.length - LIMITE;

  return (
    <div className="space-y-2">
      {visibles.map((p) => (
        <div key={p.id} className="flex justify-between items-center text-sm">
          <span className="text-gray-700">{MESES[p.mes]} {p.anio}</span>
          <div className="flex items-center gap-2">
            <span className="text-gray-600">${p.monto.toLocaleString("es-CL")}</span>
            <span className="text-xs text-gray-400">
              {new Date(p.fechaPago).toLocaleDateString("es-CL", { timeZone: "UTC" })}
            </span>
            <span className="w-2.5 h-2.5 rounded-full bg-green-500 inline-block" />
          </div>
        </div>
      ))}
      {pagos.length > LIMITE && (
        <button
          onClick={() => setExpandido(!expandido)}
          className="w-full text-xs font-medium text-blue-600 hover:text-blue-700 py-1 text-left"
        >
          {expandido ? "Ver menos" : `Ver más (${ocultos} mes${ocultos === 1 ? "" : "es"} más)`}
        </button>
      )}
    </div>
  );
}
