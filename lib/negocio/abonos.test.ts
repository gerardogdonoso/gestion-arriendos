// Tests del ciclo de abonos — RN-017, RN-018, D-06
// El corte es por `createdAt` (cuándo se registró el abono), no por `fechaAbono`.

import { describe, expect, it } from "vitest";
import { abonosDelCiclo, creditoDisponible } from "./abonos";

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

// D-11 / B-008: lo que sobra al pagar un mes sigue como crédito del mes siguiente.
const pagoDe = (confirmadoEn: string, monto = 150_000) => ({ confirmadoEn: en(confirmadoEn), monto });

describe("creditoDisponible", () => {
  it("sin pagos de mes, el crédito es la suma de los abonos", () => {
    expect(creditoDisponible([abono(1, "2026-10-01T15:00:00Z", 100_000), abono(2, "2026-10-03T15:00:00Z", 30_000)], [])).toBe(130_000);
  });

  it("caso B-008 (hab 2-3): 110.000 + 170.000 y se paga noviembre (150.000) → quedan 130.000, no 0", () => {
    const abonos = [abono(178, "2026-11-05T17:12:20Z", 110_000), abono(189, "2026-12-01T03:47:59Z", 170_000)];
    const pagos = [pagoDe("2026-11-05T17:11:54Z"), pagoDe("2026-12-01T03:48:20Z")];

    expect(creditoDisponible(abonos, pagos)).toBe(130_000);
    // La regla vieja perdía el sobrante: después del último pago no quedaba ningún abono.
    expect(abonosDelCiclo(abonos, pagos)).toEqual([]);
  });

  it("la regla del dueño (D-11): 110.000 un mes y 150.000 al siguiente pagan el mes viejo y dejan 110.000 para el actual", () => {
    const abonos = [abono(1, "2026-10-02T20:59:04Z", 110_000), abono(2, "2026-11-05T17:11:00Z", 150_000)];

    expect(creditoDisponible(abonos, [pagoDe("2026-11-05T17:11:30Z")])).toBe(110_000);
  });

  it("lo que sobra se suma a los abonos que llegan después", () => {
    const abonos = [abono(1, "2026-11-30T15:00:00Z", 170_000), abono(2, "2026-12-05T15:00:00Z", 20_000)];

    expect(creditoDisponible(abonos, [pagoDe("2026-11-30T15:00:21Z", 40_000)])).toBe(150_000);
  });

  it("un pago de mes sin crédito («Confirmar pago» directo) no descuenta nada de lo que llega después", () => {
    expect(creditoDisponible([abono(1, "2026-10-10T15:00:00Z", 60_000)], [pagoDe("2026-10-05T15:00:00Z")])).toBe(60_000);
  });

  it("varios meses pagados en un mismo clic se descuentan juntos", () => {
    const instante = "2026-10-10T15:00:00Z";
    const abonos = [abono(1, "2026-10-09T15:00:00Z", 320_000)];

    expect(creditoDisponible(abonos, [pagoDe(instante), pagoDe(instante)])).toBe(20_000);
  });

  it("empate de instante (alta, B-006): el abono inicial lo paga el mes de entrada y no queda crédito", () => {
    const ahora = "2026-10-06T16:29:00.000Z";

    expect(creditoDisponible([abono(1, ahora, 150_000)], [pagoDe(ahora)])).toBe(0);
  });

  it("el cierre por baja (D-03) usa todo el crédito: no queda nada", () => {
    expect(creditoDisponible([abono(1, "2026-07-19T03:39:00Z", 80_000)], [pagoDe("2026-07-22T03:23:00Z", 80_000)])).toBe(0);
  });

  it("sin sobrantes, da lo mismo que sumar abonosDelCiclo", () => {
    const abonos = [abono(1, "2026-08-10T15:00:00Z", 150_000), abono(2, "2026-09-10T15:00:00Z", 100_000), abono(3, "2026-09-12T15:00:00Z", 50_000), abono(4, "2026-10-10T15:00:00Z", 70_000)];
    const pagos = [pagoDe("2026-08-20T15:00:00Z"), pagoDe("2026-09-20T15:00:00Z")];
    const sumaCiclo = abonosDelCiclo(abonos, pagos).reduce((s, a) => s + a.monto, 0);

    expect(creditoDisponible(abonos, pagos)).toBe(sumaCiclo);
    expect(sumaCiclo).toBe(70_000);
  });
});
