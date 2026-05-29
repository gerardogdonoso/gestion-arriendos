// Tests de validaciones — RN-001

import { describe, expect, it } from "vitest";
import { validarHabitacionDisponible } from "./pagos";

describe("validarHabitacionDisponible (RN-001)", () => {
  const ocupadas = [
    { piso: 1, habitacion: 3 },
    { piso: 2, habitacion: 1 },
  ];

  it("acepta habitación libre", () => {
    expect(validarHabitacionDisponible(1, 4, ocupadas)).toEqual({ valido: true });
    expect(validarHabitacionDisponible(2, 2, ocupadas)).toEqual({ valido: true });
  });

  it("rechaza habitación ocupada", () => {
    const r = validarHabitacionDisponible(1, 3, ocupadas);
    expect(r.valido).toBe(false);
    expect(r.error).toMatch(/ocupada/i);
  });

  it("considera piso al comparar habitaciones", () => {
    // Hab 1 en piso 1 está libre aunque hab 1 en piso 2 esté ocupada
    expect(validarHabitacionDisponible(1, 1, ocupadas)).toEqual({ valido: true });
  });
});
