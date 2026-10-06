// Validación del primer mes al registrar un arrendatario.
// BRD: RN-015 | decisiones D-01, D-09 | SPEC §5.7
//
// Función pura: se usa en el formulario (mismo mensaje en pantalla) y en la frontera del
// API (defensa en profundidad). El error cita la regla, como exige el patrón de §5.7.

export type PrimerPagoEstado = "completo" | "parcial";

/** Lo que el alta registra como abono inicial. */
export type PrimerPagoValido = { estado: PrimerPagoEstado; monto: number };

export type ResultadoPrimerPago =
  | { valido: true; datos: PrimerPagoValido }
  | { valido: false; error: string };

const clp = (n: number) => `$${n.toLocaleString("es-CL")}`;

function aNumero(valor: unknown): number | null {
  if (valor === null || valor === undefined || valor === "") return null;
  const n = Number(valor);
  return Number.isFinite(n) ? n : null;
}

/**
 * @param estado            Opción elegida: "completo" | "parcial".
 * @param primerPagoMonto   Monto recibido. Con "completo" puede venir vacío (se asume el arriendo).
 * @param monto             Arriendo mensual, ya validado contra LIMITES.
 * @param mesesPorBackfill  Meses posteriores a la entrada que D-01 confirmaría (0 = ninguno).
 */
export function validarPrimerPago(input: {
  estado: unknown;
  primerPagoMonto: unknown;
  monto: number;
  mesesPorBackfill: number;
}): ResultadoPrimerPago {
  const { estado, primerPagoMonto, monto, mesesPorBackfill } = input;

  if (estado !== "completo" && estado !== "parcial") {
    return { valido: false, error: "Indica el estado del primer mes: pago completo o abono parcial (RN-015)" };
  }

  const recibido = aNumero(primerPagoMonto);

  if (estado === "completo") {
    if (recibido !== null && recibido !== monto) {
      return {
        valido: false,
        error: `Con "Pago completo recibido" el abono inicial es el monto mensual (${clp(monto)}) (RN-015)`,
      };
    }
    return { valido: true, datos: { estado: "completo", monto } };
  }

  // Abono parcial: solo cuando el mes de entrada es el último vencido. Si D-01 confirmara
  // meses posteriores, el mes de entrada quedaría abierto detrás de meses pagados y el
  // semáforo lo mostraría verde con deuda escondida (D-09).
  if (mesesPorBackfill > 0) {
    return {
      valido: false,
      error:
        "Con fecha de entrada en un mes anterior el primer mes se registra como pago completo: los meses siguientes se marcan pagados automáticamente (RN-015, D-01)",
    };
  }
  if (recibido === null || recibido <= 0) {
    return { valido: false, error: "Indica el monto recibido, mayor que $0 (RN-015)" };
  }
  if (recibido >= monto) {
    return {
      valido: false,
      error: `El abono parcial debe ser menor que ${clp(monto)}. Si recibiste el mes completo, elige "Pago completo recibido" (RN-015)`,
    };
  }
  return { valido: true, datos: { estado: "parcial", monto: recibido } };
}
