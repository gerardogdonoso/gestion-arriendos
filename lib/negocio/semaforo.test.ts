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

  it("retorna 'al_dia' cuando faltan más de 1 día (sin confirmar)", () => {
    // hoy = 15-may, día de pago = 20 → faltan 5 días → verde sin urgencia
    expect(calcularEstadoPago(20, HOY, 5, 2026, false)).toBe("al_dia");
    // día de pago = 30 → faltan 15 días → verde
    expect(calcularEstadoPago(30, HOY, 5, 2026, false)).toBe("al_dia");
    // caso real: llegó 28-may, paga día 30 en junio → 1-jun, faltan 29 días
    const hoy1Jun = new Date(Date.UTC(2026, 5, 1, 12, 0, 0));
    expect(calcularEstadoPago(30, hoy1Jun, 6, 2026, false)).toBe("al_dia");
  });

  it("retorna 'pendiente' cuando falta 1 día o vence hoy (alerta)", () => {
    // hoy = 15-may, día de pago = 16 → falta 1 día → amarillo
    expect(calcularEstadoPago(16, HOY, 5, 2026, false)).toBe("pendiente");
    // día de pago = 15 → vence hoy (diasRestantes=0) → amarillo, aún puede pagar
    expect(calcularEstadoPago(15, HOY, 5, 2026, false)).toBe("pendiente");
  });

  it("retorna 'vencido' cuando ya pasó el día de pago", () => {
    // hoy = 15-may, día de pago = 14 → venció ayer → rojo
    expect(calcularEstadoPago(14, HOY, 5, 2026, false)).toBe("vencido");
    // día de pago = 10 → 5 días después → rojo
    expect(calcularEstadoPago(10, HOY, 5, 2026, false)).toBe("vencido");
  });

  it("respeta TZ Chile en el límite del día (UTC vs America/Santiago)", () => {
    // hoy = 2026-05-15 03:00 UTC = 2026-05-14 23:00 Chile (UTC-4)
    // En Chile aún es día 14. Día de pago 15 → falta 1 día → pendiente
    const hoy14ChilePM = new Date(Date.UTC(2026, 4, 15, 3, 0, 0));
    expect(calcularEstadoPago(15, hoy14ChilePM, 5, 2026, false)).toBe("pendiente");

    // hoy = 2026-05-15 05:00 UTC = 2026-05-15 01:00 Chile → ya es día 15
    // Día de pago 15 → vence hoy (diasRestantes=0) → pendiente (amarillo, aún no rojo)
    const hoy15ChileAM = new Date(Date.UTC(2026, 4, 15, 5, 0, 0));
    expect(calcularEstadoPago(15, hoy15ChileAM, 5, 2026, false)).toBe("pendiente");
    // Día de pago 14 → venció ayer → vencido
    expect(calcularEstadoPago(14, hoy15ChileAM, 5, 2026, false)).toBe("vencido");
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
