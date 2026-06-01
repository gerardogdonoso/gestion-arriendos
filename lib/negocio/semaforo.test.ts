// Tests de semáforo de pagos — DA-010
// Fuente: docs/BRD.md §5, §6

import { describe, expect, it } from "vitest";
import {
  calcularDiasParaProximoPago,
  calcularDiasRestantes,
  calcularEstadoPago,
} from "./semaforo";

describe("calcularEstadoPago", () => {
  const HOY = new Date(Date.UTC(2026, 4, 15, 12, 0, 0)); // 15-may-2026 UTC

  it("retorna 'pagado' cuando pagoConfirmado=true, independiente del día", () => {
    expect(calcularEstadoPago(5, HOY, 5, 2026, true)).toBe("pagado");
    expect(calcularEstadoPago(20, HOY, 5, 2026, true)).toBe("pagado");
    expect(calcularEstadoPago(10, HOY, 5, 2026, true)).toBe("pagado");
  });

  it("retorna 'pendiente' cuando no confirmado y aún no vence (hoy < dia de pago)", () => {
    // hoy = 15-may, día de pago = 20 → 5 días antes del vencimiento
    expect(calcularEstadoPago(20, HOY, 5, 2026, false)).toBe("pendiente");
  });

  it("retorna 'vencido' cuando no confirmado y ya pasó el día de pago", () => {
    // hoy = 15-may, día de pago = 10 → 5 días después del vencimiento
    expect(calcularEstadoPago(10, HOY, 5, 2026, false)).toBe("vencido");
  });

  it("retorna 'vencido' exactamente el día del vencimiento (límite 00:00 TZ Chile)", () => {
    // hoy = 2026-05-15 03:00 UTC = 2026-05-14 23:00 Chile (UTC-4)
    // Día de pago 15. En Chile aún es 14 → NO vencido aún
    const hoy14h59ChilePM = new Date(Date.UTC(2026, 4, 15, 3, 0, 0));
    expect(calcularEstadoPago(15, hoy14h59ChilePM, 5, 2026, false)).toBe("pendiente");

    // hoy = 2026-05-15 05:00 UTC = 2026-05-15 01:00 Chile → ya es el día 15 → vencido
    const hoy15h01ChileAM = new Date(Date.UTC(2026, 4, 15, 5, 0, 0));
    expect(calcularEstadoPago(15, hoy15h01ChileAM, 5, 2026, false)).toBe("vencido");
  });

  it("retorna 'vencido' para meses pasados sin confirmar", () => {
    expect(calcularEstadoPago(8, HOY, 4, 2026, false)).toBe("vencido"); // abril
    expect(calcularEstadoPago(1, HOY, 1, 2026, false)).toBe("vencido"); // enero
  });
});

describe("calcularDiasRestantes", () => {
  const HOY = new Date(Date.UTC(2026, 4, 15, 12, 0, 0));

  it("retorna positivo cuando no ha vencido", () => {
    expect(calcularDiasRestantes(20, HOY)).toBe(5);
  });

  it("retorna negativo cuando ya venció", () => {
    expect(calcularDiasRestantes(10, HOY)).toBe(-5);
  });

  it("retorna 0 exactamente el día de pago (en TZ Chile)", () => {
    const hoy15h01ChileAM = new Date(Date.UTC(2026, 4, 15, 5, 0, 0));
    expect(calcularDiasRestantes(15, hoy15h01ChileAM)).toBe(0);
  });
});

describe("calcularDiasParaProximoPago", () => {
  const HOY = new Date(Date.UTC(2026, 4, 15, 12, 0, 0)); // 15-may-2026

  it("mes no pagado: días hasta vencimiento del mes actual", () => {
    expect(calcularDiasParaProximoPago(20, HOY, false)).toBe(5);
  });

  it("mes pagado: días hasta el día de pago del mes siguiente", () => {
    // día 8 → próximo 8 de junio = 24 días desde 15 de mayo
    expect(calcularDiasParaProximoPago(8, HOY, true)).toBe(24);
  });

  it("mes pagado con cambio de año", () => {
    const hoyDic = new Date(Date.UTC(2026, 11, 20, 12, 0, 0)); // 20-dic-2026
    // día 8 → próximo 8 de enero = 19 días
    expect(calcularDiasParaProximoPago(8, hoyDic, true)).toBe(19);
  });
});
