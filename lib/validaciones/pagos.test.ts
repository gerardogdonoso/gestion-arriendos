// Tests de validaciones de pagos — RN-011, RN-001, RN-017
// Fuente: docs/BRD.md §5, docs/SPEC.md §5.7

import { describe, expect, it } from "vitest";
import {
  validarHabitacionDisponible,
  validarMesPago,
  validarSobrepago,
} from "./pagos";

describe("validarMesPago (RN-011 extendida, anticipos hasta 12 meses)", () => {
  const HOY = new Date(2026, 4, 15); // 15-may-2026

  it("acepta pago del mes actual", () => {
    expect(validarMesPago(5, 2026, HOY)).toEqual({ valido: true });
  });

  it("acepta pago de meses pasados (retroactivos, RN-012)", () => {
    expect(validarMesPago(4, 2026, HOY)).toEqual({ valido: true });
    expect(validarMesPago(12, 2025, HOY)).toEqual({ valido: true });
    expect(validarMesPago(1, 2020, HOY)).toEqual({ valido: true });
  });

  it("acepta anticipo del mes siguiente", () => {
    expect(validarMesPago(6, 2026, HOY)).toEqual({ valido: true });
  });

  it("acepta anticipo de hasta 12 meses (cruzando año)", () => {
    // hoy=may/2026, +12 meses = may/2027
    expect(validarMesPago(5, 2027, HOY)).toEqual({ valido: true });
  });

  it("acepta anticipos intermedios dentro del rango", () => {
    expect(validarMesPago(12, 2026, HOY)).toEqual({ valido: true });
    expect(validarMesPago(1, 2027, HOY)).toEqual({ valido: true });
    expect(validarMesPago(4, 2027, HOY)).toEqual({ valido: true });
  });

  it("rechaza anticipos más allá de 12 meses", () => {
    const r = validarMesPago(6, 2027, HOY); // 13 meses
    expect(r.valido).toBe(false);
    expect(r.error).toMatch(/fuera de rango/i);
    expect(r.error).toMatch(/12/);
  });

  it("rechaza anticipos muy lejanos (años futuros)", () => {
    expect(validarMesPago(1, 2028, HOY).valido).toBe(false);
    expect(validarMesPago(12, 2030, HOY).valido).toBe(false);
  });
});

describe("validarSobrepago (RN-017)", () => {
  const ESPERADO = 150_000;

  it("acepta primer abono parcial", () => {
    expect(validarSobrepago(50_000, ESPERADO, 0)).toEqual({ valido: true });
  });

  it("acepta pago completo de una vez", () => {
    expect(validarSobrepago(ESPERADO, ESPERADO, 0)).toEqual({ valido: true });
  });

  it("acepta abono que completa exactamente el mes", () => {
    expect(validarSobrepago(100_000, ESPERADO, 50_000)).toEqual({ valido: true });
  });

  it("rechaza abono cuando el mes ya está completo", () => {
    const r = validarSobrepago(150_000, ESPERADO, 150_000);
    expect(r.valido).toBe(false);
    expect(r.error).toMatch(/supera/i);
    expect(r.error).toMatch(/RN-017/);
  });

  it("rechaza abono que excede parcialmente el monto esperado", () => {
    const r = validarSobrepago(100_000, ESPERADO, 100_000);
    expect(r.valido).toBe(false);
    expect(r.error).toMatch(/50\.000|50000/);
  });

  it("sugiere alternativa (anticipo) en el mensaje", () => {
    const r = validarSobrepago(50_000, ESPERADO, 150_000);
    expect(r.valido).toBe(false);
    expect(r.error).toMatch(/anticipo/i);
  });
});

describe("validarHabitacionDisponible (RN-001, CB-007)", () => {
  const ocupadas = [
    { piso: 1, habitacion: 5 },
    { piso: 2, habitacion: 3 },
  ];

  it("acepta habitación libre", () => {
    expect(validarHabitacionDisponible(1, 4, ocupadas)).toEqual({ valido: true });
    expect(validarHabitacionDisponible(2, 5, ocupadas)).toEqual({ valido: true });
  });

  it("rechaza habitación ocupada con mensaje útil que cita la regla", () => {
    const r = validarHabitacionDisponible(1, 5, ocupadas);
    expect(r.valido).toBe(false);
    expect(r.error).toContain("ocupada");
    expect(r.error).toContain("RN-001");
  });

  it("lista vacía de ocupadas → siempre disponible", () => {
    expect(validarHabitacionDisponible(1, 1, [])).toEqual({ valido: true });
  });
});
