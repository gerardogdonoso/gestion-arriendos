// Tests de validaciones de pagos — RN-011, RN-001
// Fuente: docs/BRD.md §5

import { describe, expect, it } from "vitest";
import { validarHabitacionDisponible, validarMesPago } from "./pagos";

describe("validarMesPago (RN-011)", () => {
  const HOY = new Date(2026, 4, 15); // 15-may-2026

  it("acepta pago del mes actual", () => {
    expect(validarMesPago(5, 2026, HOY)).toEqual({ valido: true });
  });

  it("acepta pago de meses pasados (retroactivos, RN-012)", () => {
    expect(validarMesPago(4, 2026, HOY)).toEqual({ valido: true });
    expect(validarMesPago(12, 2025, HOY)).toEqual({ valido: true });
  });

  it("rechaza pago de mes futuro en el año actual", () => {
    const r = validarMesPago(6, 2026, HOY);
    expect(r.valido).toBe(false);
    expect(r.error).toMatch(/futuros/i);
  });

  it("rechaza pago de cualquier mes en un año futuro", () => {
    const r = validarMesPago(1, 2027, HOY);
    expect(r.valido).toBe(false);
    expect(r.error).toMatch(/futuros/i);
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
