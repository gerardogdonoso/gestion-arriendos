// Tests de semáforo de pagos — DA-010
// Fuente: docs/BRD.md §5, §6

import { describe, expect, it } from "vitest";
import {
  calcularDiasParaProximoPago,
  calcularDiasRestantes,
  calcularEstadoPago,
  tieneDeudaVencida,
  primerMesConDeuda,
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

  it("retorna 'pendiente' cuando falta 1 o 2 días (alerta, aún no vence)", () => {
    // hoy = 15-may, día de pago = 16 → falta 1 día → amarillo
    expect(calcularEstadoPago(16, HOY, 5, 2026, false)).toBe("pendiente");
    // día de pago = 17 → faltan 2 días → amarillo
    expect(calcularEstadoPago(17, HOY, 5, 2026, false)).toBe("pendiente");
  });

  it("retorna 'vencido' cuando vence hoy o ya pasó (BRD DA-010: hoy >= día de pago)", () => {
    // hoy = 15-may, día de pago = 15 → vence hoy (diasRestantes=0) → rojo (hoy >= día)
    expect(calcularEstadoPago(15, HOY, 5, 2026, false)).toBe("vencido");
    // día de pago = 14 → venció ayer → rojo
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
    // Día de pago 15 → vence hoy (diasRestantes=0) → vencido (BRD DA-010: hoy >= día)
    const hoy15ChileAM = new Date(Date.UTC(2026, 4, 15, 5, 0, 0));
    expect(calcularEstadoPago(15, hoy15ChileAM, 5, 2026, false)).toBe("vencido");
    // Día de pago 14 → venció ayer → vencido
    expect(calcularEstadoPago(14, hoy15ChileAM, 5, 2026, false)).toBe("vencido");
  });

  it("retorna 'vencido' para meses pasados sin confirmar", () => {
    expect(calcularEstadoPago(8, HOY, 4, 2026, false)).toBe("vencido"); // abril
    expect(calcularEstadoPago(1, HOY, 1, 2026, false)).toBe("vencido"); // enero
  });

  it("retorna 'pagado' cuando pagó el mes actual aunque tenga deuda histórica", () => {
    // pagoConfirmado=true tiene prioridad sobre deudaVencida=true
    expect(calcularEstadoPago(10, HOY, 5, 2026, true, true)).toBe("pagado");
  });

  it("retorna 'vencido' cuando NO pagó el mes actual y tiene deuda histórica", () => {
    expect(calcularEstadoPago(10, HOY, 5, 2026, false, true)).toBe("vencido");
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

describe("tieneDeudaVencida", () => {
  // Arrendatario entró el 2026-01-15: debe haber pagado ene, feb, mar, abr
  // si hoy es 2026-05-10 (mesActual=5, anioActual=2026).
  const entrada = new Date("2026-01-15T12:00:00Z");

  it("retorna false cuando todos los meses anteriores están pagados", () => {
    const pagos = [
      { mes: 1, anio: 2026 },
      { mes: 2, anio: 2026 },
      { mes: 3, anio: 2026 },
      { mes: 4, anio: 2026 },
    ];
    expect(tieneDeudaVencida(pagos, entrada, 5, 2026)).toBe(false);
  });

  it("retorna true cuando falta un mes intermedio", () => {
    const pagos = [
      { mes: 1, anio: 2026 },
      // mes 2 sin pagar
      { mes: 3, anio: 2026 },
      { mes: 4, anio: 2026 },
    ];
    expect(tieneDeudaVencida(pagos, entrada, 5, 2026)).toBe(true);
  });

  it("retorna true cuando falta el mes más reciente anterior (mes 4)", () => {
    const pagos = [
      { mes: 1, anio: 2026 },
      { mes: 2, anio: 2026 },
      { mes: 3, anio: 2026 },
      // mes 4 sin pagar
    ];
    expect(tieneDeudaVencida(pagos, entrada, 5, 2026)).toBe(true);
  });

  it("retorna false cuando el arrendatario lleva solo un mes (mes actual = mes entrada)", () => {
    // Entró en mayo, hoy es mayo: no hay meses previos que revisar
    const entradaMayo = new Date("2026-05-10T12:00:00Z");
    expect(tieneDeudaVencida([], entradaMayo, 5, 2026)).toBe(false);
  });

  it("no revisa el mes actual (solo meses anteriores)", () => {
    // Solo hay pago de mayo (mes actual), pero ene-abr pagados
    const pagos = [
      { mes: 1, anio: 2026 },
      { mes: 2, anio: 2026 },
      { mes: 3, anio: 2026 },
      { mes: 4, anio: 2026 },
      { mes: 5, anio: 2026 }, // mes actual — no cuenta en la revisión
    ];
    expect(tieneDeudaVencida(pagos, entrada, 5, 2026)).toBe(false);
  });

  it("detecta deuda al cruzar año nuevo", () => {
    const entradaDic = new Date("2025-12-01T12:00:00Z");
    // dic 2025 sin pagar, ene 2026 pagado, hoy feb 2026
    const pagos = [{ mes: 1, anio: 2026 }];
    expect(tieneDeudaVencida(pagos, entradaDic, 2, 2026)).toBe(true);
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

  it("con deuda histórica: días desde el primer mes impago (negativo)", () => {
    // hoy = 1-jun-2026, primer impago = mayo-2026, día de pago = 25
    // mayo-25 → jun-1 = -7 días
    const HOY_JUN = new Date(Date.UTC(2026, 5, 1, 12, 0, 0));
    expect(calcularDiasParaProximoPago(25, HOY_JUN, false, { mes: 5, anio: 2026 })).toBe(-7);
  });

  // Regresión: el contador de días vencidos volvía a cero al llegar el día de pago
  // del mes nuevo, porque se anclaba en el mes en curso en vez de en la deuda vieja.
  it("caso Daniel: pasar el día de pago del mes nuevo NO reinicia el contador", () => {
    // paga el día 4, debe agosto-2026; hoy = 7-sep-2026 → la deuda empezó el 4-ago
    const hoy = new Date(Date.UTC(2026, 8, 7, 12, 0, 0));
    expect(calcularDiasParaProximoPago(4, hoy, false, { mes: 8, anio: 2026 })).toBe(-34);
  });

  it("los días vencidos sólo crecen mientras no se pague (incluido el día de pago)", () => {
    const dias = [3, 4, 5, 30].map((d) =>
      calcularDiasParaProximoPago(
        4,
        new Date(Date.UTC(2026, 8, d, 12, 0, 0)),
        false,
        { mes: 8, anio: 2026 }
      )
    );
    expect(dias).toEqual([-30, -31, -32, -57]);
  });

  it("cruzar a otro mes tampoco reinicia: el ancla sigue siendo agosto", () => {
    const hoyOct = new Date(Date.UTC(2026, 9, 1, 12, 0, 0)); // 1-oct-2026
    expect(calcularDiasParaProximoPago(4, hoyOct, false, { mes: 8, anio: 2026 })).toBe(-58);
  });

  it("con deuda histórica pero mes pagado: ignora la deuda, apunta al mes siguiente", () => {
    const HOY_JUN = new Date(Date.UTC(2026, 5, 1, 12, 0, 0));
    // mesActualPagado=true → julio-25, aunque haya deuda pasada
    expect(calcularDiasParaProximoPago(25, HOY_JUN, true, { mes: 5, anio: 2026 })).toBe(54);
  });

  it("sin deuda histórica (null): comportamiento normal hacia el mes actual", () => {
    const HOY_JUN = new Date(Date.UTC(2026, 5, 1, 12, 0, 0));
    expect(calcularDiasParaProximoPago(25, HOY_JUN, false, null)).toBe(24);
  });
});

describe("primerMesConDeuda", () => {
  const entrada = new Date(Date.UTC(2026, 2, 25, 12, 0, 0)); // 25-mar-2026

  it("sin pagos: retorna el mes de entrada (ahí empezó la deuda)", () => {
    // hoy = jun → primer mes sin pagar = marzo, no mayo
    expect(primerMesConDeuda([], entrada, 6, 2026)).toEqual({ mes: 3, anio: 2026 });
  });

  it("todos los meses pagados: retorna null", () => {
    const pagos = [
      { mes: 3, anio: 2026 },
      { mes: 4, anio: 2026 },
      { mes: 5, anio: 2026 },
    ];
    expect(primerMesConDeuda(pagos, entrada, 6, 2026)).toBeNull();
  });

  it("falta sólo el último mes: retorna ese mes", () => {
    const pagos = [{ mes: 3, anio: 2026 }, { mes: 4, anio: 2026 }];
    expect(primerMesConDeuda(pagos, entrada, 6, 2026)).toEqual({ mes: 5, anio: 2026 });
  });

  it("faltan varios meses: retorna el MÁS ANTIGUO", () => {
    // marzo pagado, abril NO, mayo NO → primer impago = abril
    const pagos = [{ mes: 3, anio: 2026 }];
    expect(primerMesConDeuda(pagos, entrada, 6, 2026)).toEqual({ mes: 4, anio: 2026 });
  });

  it("entró este mes: retorna null (no hay meses anteriores)", () => {
    const entradaJun = new Date(Date.UTC(2026, 5, 1, 12, 0, 0));
    expect(primerMesConDeuda([], entradaJun, 6, 2026)).toBeNull();
  });

  it("caso Daniel: pagó enero-julio, debe agosto; en octubre el ancla sigue en agosto", () => {
    const entradaEne = new Date(Date.UTC(2026, 0, 4, 12, 0, 0)); // 4-ene-2026
    const pagos = [1, 2, 3, 4, 5, 6, 7].map((mes) => ({ mes, anio: 2026 }));
    expect(primerMesConDeuda(pagos, entradaEne, 9, 2026)).toEqual({ mes: 8, anio: 2026 });
    expect(primerMesConDeuda(pagos, entradaEne, 10, 2026)).toEqual({ mes: 8, anio: 2026 });
  });
});
