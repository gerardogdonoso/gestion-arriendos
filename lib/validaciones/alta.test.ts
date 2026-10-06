// Tests de la validación del primer mes — RN-015, D-01, D-09

import { describe, expect, it } from "vitest";
import { validarPrimerPago } from "./alta";

const validar = (estado: unknown, primerPagoMonto: unknown, mesesPorBackfill = 0) =>
  validarPrimerPago({ estado, primerPagoMonto, monto: 150_000, mesesPorBackfill });

describe("validarPrimerPago — pago completo", () => {
  it("sin monto, o con el monto mensual: válido y el abono inicial es el arriendo", () => {
    for (const recibido of [null, undefined, "", 150_000, "150000"]) {
      expect(validar("completo", recibido)).toEqual({ valido: true, datos: { estado: "completo", monto: 150_000 } });
    }
  });

  it("con un monto distinto del arriendo: inválido (el completo no admite otro monto)", () => {
    const r = validar("completo", 100_000);

    expect(r.valido).toBe(false);
    if (!r.valido) expect(r.error).toMatch(/monto mensual.*RN-015/);
  });

  it("sigue permitido en un registro histórico (con backfill)", () => {
    expect(validar("completo", null, 2).valido).toBe(true);
  });
});

describe("validarPrimerPago — abono parcial", () => {
  it("100.000 de 150.000: válido y el abono inicial es lo recibido", () => {
    expect(validar("parcial", 100_000)).toEqual({ valido: true, datos: { estado: "parcial", monto: 100_000 } });
    expect(validar("parcial", "100000")).toEqual({ valido: true, datos: { estado: "parcial", monto: 100_000 } });
  });

  it.each([
    ["cero", 0],
    ["negativo", -1],
    ["texto", "abc"],
    ["NaN", NaN],
    ["vacío", ""],
    ["undefined", undefined],
    ["null", null],
  ])("rechaza un monto %s", (_motivo, recibido) => {
    const r = validar("parcial", recibido);

    expect(r.valido).toBe(false);
    if (!r.valido) expect(r.error).toMatch(/mayor que \$0.*RN-015/);
  });

  it("igual o mayor que el arriendo: inválido y sugiere elegir pago completo", () => {
    for (const recibido of [150_000, 200_000]) {
      const r = validar("parcial", recibido);

      expect(r.valido).toBe(false);
      if (!r.valido) expect(r.error).toMatch(/menor que \$150\.000.*Pago completo recibido.*RN-015/);
    }
  });

  it("no disponible en un registro histórico (D-01 confirmaría meses posteriores)", () => {
    const r = validar("parcial", 100_000, 2);

    expect(r.valido).toBe(false);
    if (!r.valido) expect(r.error).toMatch(/pago completo.*D-01/);
  });
});

describe("validarPrimerPago — estado", () => {
  it.each([["ninguno"], ["pendiente"], [undefined], [null], [42], [""]])("rechaza el estado %s", (estado) => {
    const r = validar(estado, 150_000);

    expect(r.valido).toBe(false);
    if (!r.valido) expect(r.error).toMatch(/pago completo o abono parcial.*RN-015/);
  });
});
