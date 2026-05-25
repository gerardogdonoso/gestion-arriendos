// Tests de semáforo de pagos — DA-010
// Fuente: docs/BRD.md §5, §6

import { describe, expect, it } from "vitest";
import {
  calcularDiasParaProximoPago,
  calcularDiasRestantes,
  calcularEstadoPago,
} from "./semaforo";

describe("calcularEstadoPago", () => {
  // hoy fijo: 2026-05-15 12:00 UTC (no afecta cálculos porque comparamos en TZ Chile)
  const HOY = new Date(Date.UTC(2026, 4, 15, 12, 0, 0));

  it("retorna 'pagado' cuando el monto abonado iguala o supera el esperado", () => {
    expect(calcularEstadoPago(100_000, 100_000, 5, HOY, 5, 2026)).toBe("pagado");
    expect(calcularEstadoPago(100_000, 150_000, 5, HOY, 5, 2026)).toBe("pagado");
  });

  it("retorna 'parcial' cuando hay abono pero no completa el monto", () => {
    expect(calcularEstadoPago(100_000, 50_000, 5, HOY, 5, 2026)).toBe("parcial");
    expect(calcularEstadoPago(100_000, 99_999, 5, HOY, 5, 2026)).toBe("parcial");
  });

  it("retorna 'pagado' (verde) cuando aún no llega el día de pago y no hay abono", () => {
    // hoy = 15-may, día de pago = 20 → 5 días antes del vencimiento, sin abono
    expect(calcularEstadoPago(100_000, 0, 20, HOY, 5, 2026)).toBe("pagado");
  });

  it("retorna 'vencido' cuando pasó el día de pago y no hay abono", () => {
    // hoy = 15-may, día de pago = 10 → 5 días después del vencimiento, sin abono
    expect(calcularEstadoPago(100_000, 0, 10, HOY, 5, 2026)).toBe("vencido");
  });

  it("retorna 'vencido' exactamente el día del vencimiento sin abono (límite 00:00 TZ Chile)", () => {
    // hoy = 2026-05-15 03:00 UTC = 2026-05-14 23:00 Chile (UTC-4 en mayo)
    // Día de pago 15. En Chile aún es 14, entonces NO vencido aún.
    const hoy14h59ChilePM = new Date(Date.UTC(2026, 4, 15, 3, 0, 0));
    expect(calcularEstadoPago(100_000, 0, 15, hoy14h59ChilePM, 5, 2026)).toBe("pagado");

    // hoy = 2026-05-15 04:00 UTC = 2026-05-15 00:00 Chile → ya vencido
    const hoyMidnightChile = new Date(Date.UTC(2026, 4, 15, 4, 0, 0));
    expect(calcularEstadoPago(100_000, 0, 15, hoyMidnightChile, 5, 2026)).toBe("vencido");
  });
});

describe("calcularDiasRestantes", () => {
  it("retorna positivo cuando faltan días para el pago", () => {
    // hoy = 15-may Chile, día pago = 20 → faltan 5
    const hoy = new Date(Date.UTC(2026, 4, 15, 16, 0, 0)); // 12:00 Chile
    expect(calcularDiasRestantes(20, hoy)).toBe(5);
  });

  it("retorna 0 cuando hoy es el día de pago", () => {
    const hoy = new Date(Date.UTC(2026, 4, 15, 16, 0, 0));
    expect(calcularDiasRestantes(15, hoy)).toBe(0);
  });

  it("retorna negativo cuando ya pasó el día de pago", () => {
    // hoy = 15-may, día pago = 10 → -5 (5 vencido)
    const hoy = new Date(Date.UTC(2026, 4, 15, 16, 0, 0));
    expect(calcularDiasRestantes(10, hoy)).toBe(-5);
  });
});

describe("calcularDiasParaProximoPago", () => {
  it("si mes actual está pagado, calcula días hasta el día de pago del mes siguiente", () => {
    // hoy = 2026-05-15 Chile, día pago = 10, mes actual pagado
    // Próximo pago = 10-jun-2026 (26 días)
    const hoy = new Date(Date.UTC(2026, 4, 15, 16, 0, 0));
    expect(calcularDiasParaProximoPago(10, hoy, true)).toBe(26);
  });

  it("si mes actual NO está pagado y aún no vence, retorna días restantes positivos", () => {
    // hoy = 2026-05-15, día pago = 20 → faltan 5
    const hoy = new Date(Date.UTC(2026, 4, 15, 16, 0, 0));
    expect(calcularDiasParaProximoPago(20, hoy, false)).toBe(5);
  });

  it("si mes actual NO está pagado y ya venció, retorna negativo (días de atraso)", () => {
    // hoy = 2026-05-15, día pago = 10 → -5
    const hoy = new Date(Date.UTC(2026, 4, 15, 16, 0, 0));
    expect(calcularDiasParaProximoPago(10, hoy, false)).toBe(-5);
  });

  it("maneja el cambio de año (diciembre → enero)", () => {
    // hoy = 15-dic-2026, día pago = 5, mes actual pagado → próximo = 5-ene-2027 (21 días)
    const hoy = new Date(Date.UTC(2026, 11, 15, 16, 0, 0));
    expect(calcularDiasParaProximoPago(5, hoy, true)).toBe(21);
  });
});
