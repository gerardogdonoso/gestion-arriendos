// Tests del ciclo de abonos — RN-017, RN-018, D-06
// El corte es por `createdAt` (cuándo se registró el abono), no por `fechaAbono`.

import { describe, expect, it } from "vitest";
import { abonosDelCiclo } from "./abonos";

const en = (iso: string) => new Date(iso);
const abono = (id: number, createdAt: string, monto = 50_000) => ({ id, monto, createdAt: en(createdAt) });
const pago = (confirmadoEn: string) => ({ confirmadoEn: en(confirmadoEn) });

describe("abonosDelCiclo", () => {
  it("sin ningún mes confirmado, todos los abonos son del ciclo", () => {
    const abonos = [abono(1, "2026-10-01T15:00:00Z"), abono(2, "2026-10-03T15:00:00Z")];

    expect(abonosDelCiclo(abonos, [])).toEqual(abonos);
  });

  it("corta por la ÚLTIMA confirmación (el máximo), no por el orden del arreglo", () => {
    const abonos = [abono(1, "2026-08-10T15:00:00Z"), abono(2, "2026-09-10T15:00:00Z"), abono(3, "2026-10-10T15:00:00Z")];
    const pagos = [pago("2026-09-20T15:00:00Z"), pago("2026-08-20T15:00:00Z")]; // desordenados a propósito

    expect(abonosDelCiclo(abonos, pagos).map((a) => a.id)).toEqual([3]);
  });

  it("el corte es ESTRICTO: un abono registrado en el mismo instante que la confirmación queda fuera", () => {
    // El alta depende de esto: abono inicial y confirmación del mes con un mismo `ahora` (B-006).
    const instante = "2026-10-05T18:30:00.000Z";

    expect(abonosDelCiclo([abono(1, instante)], [pago(instante)])).toEqual([]);
    expect(abonosDelCiclo([abono(1, "2026-10-05T18:30:00.001Z")], [pago(instante)]).map((a) => a.id)).toEqual([1]);
    expect(abonosDelCiclo([abono(1, "2026-10-05T18:29:59.999Z")], [pago(instante)])).toEqual([]);
  });

  it("escenario del alta hasta B-006: confirmación fechada a las 12:00 UTC del día de entrada y abono registrado a las 14:30 UTC → el abono vuelve a contar", () => {
    const mismoDia = abono(1, "2026-10-05T14:30:00Z", 150_000);

    expect(abonosDelCiclo([mismoDia], [pago("2026-10-05T12:00:00Z")]).map((a) => a.id)).toEqual([1]);
  });

  it("conserva los campos del abono (es genérico)", () => {
    const [a] = abonosDelCiclo([abono(7, "2026-10-01T15:00:00Z", 80_000)], []);

    expect(a).toEqual({ id: 7, monto: 80_000, createdAt: en("2026-10-01T15:00:00Z") });
  });
});
