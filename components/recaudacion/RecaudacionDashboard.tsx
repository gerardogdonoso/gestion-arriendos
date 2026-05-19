"use client";

// Dashboard de recaudación con desglose mensual expandible
// BRD: PR-006, DA-014/015/016 | SPEC §2.7

import { useState } from "react";
import SemaforoEstado from "@/components/pagos/SemaforoEstado";

type Detalle = {
  arrendatarioId: number;
  nombre: string;
  piso: number;
  habitacion: number;
  monto: number;
  abonado: number;
  estado: "pagado" | "parcial" | "impago";
};

type Mes = {
  mes: number;
  recaudado: number;
  pendiente: number;
  porcentaje: number;
  detalle: Detalle[];
};

type Props = {
  data: {
    anio: number;
    totalAnual: number;
    totalMesActual: number;
    pendienteMesActual: number;
    meses: Mes[];
  };
};

const MESES = [
  "", "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
  "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre",
];

function fmtCLP(n: number): string {
  return `$${n.toLocaleString("es-CL")}`;
}

export default function RecaudacionDashboard({ data }: Props) {
  const [expanded, setExpanded] = useState<number | null>(null);

  return (
    <div className="space-y-4">
      {/* Tarjetas resumen */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="bg-gradient-to-br from-green-50 to-green-100 border border-green-200 rounded-xl p-4">
          <p className="text-xs font-medium text-green-700 uppercase tracking-wider mb-1">
            Recaudado año {data.anio}
          </p>
          <p className="text-2xl font-bold text-green-900">
            {fmtCLP(data.totalAnual)}
          </p>
        </div>
        <div className="bg-gradient-to-br from-orange-50 to-orange-100 border border-orange-200 rounded-xl p-4">
          <p className="text-xs font-medium text-orange-700 uppercase tracking-wider mb-1">
            Pendiente este mes
          </p>
          <p className="text-2xl font-bold text-orange-900">
            {fmtCLP(data.pendienteMesActual)}
          </p>
        </div>
      </div>

      {/* Desglose mensual */}
      <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
        <div className="px-4 py-3 border-b border-gray-200">
          <h2 className="font-semibold text-gray-800">Desglose mensual</h2>
        </div>

        {data.meses.length === 0 ? (
          <div className="p-6 text-center text-sm text-gray-400 italic">
            Sin recaudación registrada este año
          </div>
        ) : (
          <ul className="divide-y divide-gray-100">
            {data.meses
              .slice()
              .reverse()
              .map((m) => (
                <li key={m.mes}>
                  <button
                    onClick={() => setExpanded(expanded === m.mes ? null : m.mes)}
                    className="w-full px-4 py-3 flex items-center justify-between hover:bg-gray-50 text-left"
                  >
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <span className="font-medium text-gray-800 min-w-[80px]">
                        {MESES[m.mes]}
                      </span>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-1">
                          <div className="flex-1 bg-gray-200 rounded-full h-2 overflow-hidden">
                            <div
                              className={`h-full rounded-full ${
                                m.porcentaje >= 100
                                  ? "bg-green-500"
                                  : m.porcentaje >= 50
                                    ? "bg-yellow-500"
                                    : "bg-red-500"
                              }`}
                              style={{ width: `${Math.min(100, m.porcentaje)}%` }}
                            />
                          </div>
                          <span className="text-xs text-gray-500 min-w-[35px] text-right">
                            {m.porcentaje}%
                          </span>
                        </div>
                        <div className="flex justify-between text-xs">
                          <span className="text-green-700 font-medium">
                            {fmtCLP(m.recaudado)}
                          </span>
                          {m.pendiente > 0 && (
                            <span className="text-orange-600">
                              Falta {fmtCLP(m.pendiente)}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                    <svg
                      className={`w-4 h-4 text-gray-400 ml-2 transition-transform ${
                        expanded === m.mes ? "rotate-180" : ""
                      }`}
                      fill="none"
                      stroke="currentColor"
                      viewBox="0 0 24 24"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M19 9l-7 7-7-7"
                      />
                    </svg>
                  </button>

                  {/* Detalle expandido */}
                  {expanded === m.mes && (
                    <div className="bg-gray-50 px-4 py-3 border-t border-gray-100">
                      {m.detalle.length === 0 ? (
                        <p className="text-xs text-gray-400 italic text-center py-2">
                          Sin arrendatarios activos este mes
                        </p>
                      ) : (
                        <ul className="space-y-2">
                          {m.detalle.map((d) => (
                            <li
                              key={d.arrendatarioId}
                              className="flex items-center justify-between bg-white rounded-lg px-3 py-2 text-xs"
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <span className="text-gray-400 font-mono">
                                  Piso {d.piso} · Hab. {d.habitacion}
                                </span>
                                <span className="font-medium text-gray-800 truncate">
                                  {d.nombre}
                                </span>
                                <SemaforoEstado estado={d.estado} size="sm" />
                              </div>
                              <span className="text-gray-600 font-mono flex-shrink-0">
                                {fmtCLP(d.abonado)} / {fmtCLP(d.monto)}
                              </span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  )}
                </li>
              ))}
          </ul>
        )}
      </div>
    </div>
  );
}
