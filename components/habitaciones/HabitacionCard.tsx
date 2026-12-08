"use client";

// Tarjeta individual de habitación con semáforo
// BRD: CE-001, DA-010 | SPEC §3.2

import { useRouter } from "next/navigation";
import type { EstadoPago } from "@/types";

type HabitacionVista = {
  piso: number;
  numero: number;
  estado: "libre" | "activo";
  arrendatario?: {
    id: number;
    nombre: string;
    estadoPago: EstadoPago;
    diasRestantes: number;
    prorroga: { tipo: string; dia: number; mes: number } | null;
  };
};

type Props = {
  habitacion: HabitacionVista;
};

const BG_COLOR: Record<EstadoPago | "libre", string> = {
  pagado:    "bg-green-100 border-green-400 hover:bg-green-200",
  al_dia:    "bg-green-100 border-green-400 hover:bg-green-200",
  pendiente: "bg-yellow-100 border-yellow-400 hover:bg-yellow-200",
  vencido:   "bg-red-100 border-red-400 hover:bg-red-200",
  libre:     "bg-gray-100 border-gray-300 hover:bg-gray-200",
};

const BADGE_COLOR: Record<EstadoPago | "libre", string> = {
  pagado:    "bg-green-500",
  al_dia:    "bg-green-500",
  pendiente: "bg-yellow-500",
  vencido:   "bg-red-500",
  libre:     "bg-gray-400",
};

function formatDias(dias: number): { texto: string; vencido: boolean } {
  if (dias > 0)  return { texto: `${dias}d`,            vencido: false };
  if (dias === 0) return { texto: "hoy",                vencido: false };
  return          { texto: `${Math.abs(dias)}d venc`,   vencido: true  };
}

export default function HabitacionCard({ habitacion }: Props) {
  const router = useRouter();
  const { piso, numero, estado, arrendatario } = habitacion;
  const estadoKey = arrendatario?.estadoPago ?? "libre";

  function handleClick() {
    if (estado === "activo" && arrendatario) {
      router.push(`/arrendatarios/${arrendatario.id}`);
    } else {
      router.push(`/arrendatarios/nuevo?piso=${piso}&habitacion=${numero}`);
    }
  }

  return (
    <button
      onClick={handleClick}
      className={`
        relative w-full h-24 rounded-xl border-2 p-2.5
        flex flex-col justify-between
        transition-colors cursor-pointer text-left
        ${BG_COLOR[estadoKey]}
      `}
    >
      {/* Número de habitación */}
      <span className="text-2xl font-bold text-gray-800 leading-none">
        {numero}
      </span>

      {/* Prórroga vigente (RN-023): círculo violeta con el día que prometió pagar (violeta para no confundirse con el semáforo) */}
      {arrendatario?.prorroga && (() => {
        const { tipo, dia, mes } = arrendatario.prorroga;
        const fecha = `${String(dia).padStart(2, "0")}-${String(mes).padStart(2, "0")}`;
        const texto =
          tipo === "permanente"
            ? `Prórroga permanente: paga el día ${dia}, multa sin pagar`
            : `Prórroga: prometió pagar el ${fecha}`;
        return (
          <span
            className="absolute top-2 right-2 inline-flex items-center justify-center w-6 h-6 rounded-full bg-violet-600 text-white text-xs font-bold leading-none"
            title={texto}
            aria-label={texto}
          >
            {dia}
          </span>
        );
      })()}

      {estado === "activo" && arrendatario ? (
        <>
          {/* Nombre truncado */}
          <span className="text-xs font-medium text-gray-700 truncate w-full leading-tight">
            {arrendatario.nombre.split(" ")[0]}
          </span>

          {/* Badge días + semáforo */}
          {(() => {
            const { texto, vencido } = formatDias(arrendatario.diasRestantes);
            return (
              <div className="flex items-center justify-between w-full">
                <span className={`text-xs font-medium ${vencido ? "text-red-600" : "text-gray-500"}`}>
                  {texto}
                </span>
                <span
                  className={`w-3 h-3 rounded-full flex-shrink-0 ${BADGE_COLOR[estadoKey]}`}
                />
              </div>
            );
          })()}
        </>
      ) : (
        <span className="text-xs text-gray-400 italic">Libre</span>
      )}
    </button>
  );
}
