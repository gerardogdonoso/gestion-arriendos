// Componente semáforo de estado de pago
// BRD: DA-010 | SPEC §3.3

import type { EstadoPago } from "@/types";

type Props = {
  estado: EstadoPago | "libre";
  size?: "sm" | "md" | "lg";
  showLabel?: boolean;
};

const CONFIG = {
  pagado:  { color: "bg-green-500",  label: "Pagado",  text: "text-green-700"  },
  parcial: { color: "bg-yellow-500", label: "Parcial", text: "text-yellow-700" },
  impago:  { color: "bg-red-500",    label: "Impago",  text: "text-red-700"    },
  vencido: { color: "bg-red-700",    label: "Vencido", text: "text-red-900"    },
  libre:   { color: "bg-gray-300",   label: "Libre",   text: "text-gray-500"   },
} as const;

const SIZE = {
  sm: "w-2.5 h-2.5",
  md: "w-3.5 h-3.5",
  lg: "w-4 h-4",
} as const;

export default function SemaforoEstado({
  estado,
  size = "md",
  showLabel = false,
}: Props) {
  const { color, label, text } = CONFIG[estado];

  return (
    <span className="inline-flex items-center gap-1.5">
      <span className={`inline-block rounded-full flex-shrink-0 ${color} ${SIZE[size]}`} />
      {showLabel && (
        <span className={`text-xs font-medium ${text}`}>{label}</span>
      )}
    </span>
  );
}
