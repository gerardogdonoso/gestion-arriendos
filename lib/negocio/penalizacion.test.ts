// Tests de penalización por prórroga permanente — RN-004, RN-005, RN-016
// Fuente: docs/BRD.md §5

import { describe, expect, it } from "vitest";
import {
  calcularDiasPenalizacion,
  calcularPenalizacion,
  obtenerFechaAncla,
  primerVencimientoDesde,
  proximaFechaDePagoDesdeAncla,
  sumarUnMesAjustado,
} from "./penalizacion";

describe("sumarUnMesAjustado", () => {
  it("avanza un mes en un caso simple", () => {
    const out = sumarUnMesAjustado(new Date(2026, 0, 15)); // 15-ene-2026
    expect(out.getMonth()).toBe(1); // febrero
    expect(out.getDate()).toBe(15);
  });

  it("ajusta el día al último del mes destino si no existe (31 → 28 en febrero)", () => {
    const out = sumarUnMesAjustado(new Date(2026, 0, 31)); // 31-ene-2026
    expect(out.getMonth()).toBe(1); // febrero
    expect(out.getDate()).toBe(28); // 2026 no es bisiesto
  });

  it("ajusta el día 31 a 30 cuando el mes destino tiene 30 días", () => {
    const out = sumarUnMesAjustado(new Date(2026, 2, 31)); // 31-mar
    expect(out.getMonth()).toBe(3); // abril
    expect(out.getDate()).toBe(30);
  });
});

describe("primerVencimientoDesde", () => {
  it("si el día de pago ya pasó en el mes de entrada, salta al mes siguiente", () => {
    // Entrada el 20-may, día de pago 5 → primer vencimiento = 5-jun
    const v = primerVencimientoDesde(new Date(2026, 4, 20), 5);
    expect(v.getMonth()).toBe(5); // junio
    expect(v.getDate()).toBe(5);
  });

  it("si el día de pago aún no llegó en el mes de entrada, lo toma ese mes", () => {
    // Entrada el 1-may, día de pago 15 → primer vencimiento = 15-may
    const v = primerVencimientoDesde(new Date(2026, 4, 1), 15);
    expect(v.getMonth()).toBe(4); // mayo
    expect(v.getDate()).toBe(15);
  });
});

describe("obtenerFechaAncla", () => {
  const fechaEntrada = new Date(2026, 0, 10); // 10-ene-2026
  const diaPago = 10;

  it("sin prórrogas pagadas → ancla = primer vencimiento derivado de la entrada", () => {
    const ancla = obtenerFechaAncla(fechaEntrada, diaPago, []);
    expect(ancla.getMonth()).toBe(0); // enero
    expect(ancla.getDate()).toBe(10);
  });

  it("con prórroga permanente PAGADA → ancla = su nuevaFechaPago", () => {
    const nuevaFecha = new Date(2026, 1, 20);
    const ancla = obtenerFechaAncla(fechaEntrada, diaPago, [
      {
        tipo: "permanente",
        penalizacionPagada: true,
        nuevaFechaPago: nuevaFecha,
        createdAt: new Date(2026, 1, 1),
      },
    ]);
    expect(ancla).toEqual(nuevaFecha);
  });

  it("ignora prórrogas temporales aunque tengan nuevaFechaPago posterior", () => {
    const ancla = obtenerFechaAncla(fechaEntrada, diaPago, [
      {
        tipo: "temporal",
        penalizacionPagada: false,
        nuevaFechaPago: new Date(2026, 5, 25),
        createdAt: new Date(2026, 5, 1),
      },
    ]);
    // Ancla = primer vencimiento derivado (las temporales no cuentan)
    expect(ancla.getMonth()).toBe(0);
    expect(ancla.getDate()).toBe(10);
  });

  it("usa la prórroga permanente pagada MÁS RECIENTE", () => {
    const ancla = obtenerFechaAncla(fechaEntrada, diaPago, [
      {
        tipo: "permanente",
        penalizacionPagada: true,
        nuevaFechaPago: new Date(2026, 0, 25),
        createdAt: new Date(2026, 0, 20),
      },
      {
        tipo: "permanente",
        penalizacionPagada: true,
        nuevaFechaPago: new Date(2026, 2, 5),
        createdAt: new Date(2026, 2, 1), // más reciente
      },
    ]);
    expect(ancla.getMonth()).toBe(2); // marzo
    expect(ancla.getDate()).toBe(5);
  });

  it("ignora prórrogas permanentes con penalizacionPagada=false", () => {
    const ancla = obtenerFechaAncla(fechaEntrada, diaPago, [
      {
        tipo: "permanente",
        penalizacionPagada: false,
        nuevaFechaPago: new Date(2026, 5, 25),
        createdAt: new Date(2026, 5, 1),
      },
    ]);
    expect(ancla.getMonth()).toBe(0);
    expect(ancla.getDate()).toBe(10);
  });
});

describe("proximaFechaDePagoDesdeAncla", () => {
  it("avanza el ancla mes a mes hasta superar estrictamente 'hoy'", () => {
    const ancla = new Date(2026, 0, 10); // 10-ene-2026
    const hoy = new Date(2026, 2, 15); // 15-mar-2026
    const proxima = proximaFechaDePagoDesdeAncla(ancla, hoy);
    // 10-ene → 10-feb → 10-mar (≤ hoy, sigue) → 10-abr (>hoy, retorna)
    expect(proxima.getMonth()).toBe(3); // abril
    expect(proxima.getDate()).toBe(10);
  });
});

describe("calcularDiasPenalizacion", () => {
  const ancla = new Date(2026, 0, 10); // 10-ene-2026 (día-ancla = 10)

  it("0 días si la nueva fecha cae en el mismo día-ancla", () => {
    expect(calcularDiasPenalizacion(ancla, new Date(2026, 4, 10, 12, 0, 0))).toBe(0);
  });

  it("0 días si la nueva fecha adelanta el día de pago (día < ancla)", () => {
    expect(calcularDiasPenalizacion(ancla, new Date(2026, 4, 5, 12, 0, 0))).toBe(0);
  });

  it("calcula días positivos cuando el día nuevo es posterior al ancla", () => {
    // día-ancla 10 → nueva día 20 (mismo mes) = 10 días exactos.
    expect(calcularDiasPenalizacion(ancla, new Date(2026, 4, 20, 12, 0, 0))).toBe(10);
  });
});

describe("calcularDiasPenalizacion — regla de corrimiento (RN-004, CA-003)", () => {
  // "Se calculan los días que la fecha ha sido corrida" (día-ancla → día-nuevo),
  // independiente de cuándo se registra y de si el mes está pagado o impago.
  const anclaDia3 = new Date(2026, 0, 3, 12, 0, 0); // 3-ene-2026, día-ancla = 3

  it("CA-003: día 5 → día 15 = 10 días corridos", () => {
    const anclaDia5 = new Date(2026, 0, 5, 12, 0, 0);
    expect(calcularDiasPenalizacion(anclaDia5, new Date(2026, 5, 15, 12, 0, 0))).toBe(10);
  });

  it("caso Marcelo: día 3 → día 15 = 12 días (= $60.000 con monto 150.000)", () => {
    const dias = calcularDiasPenalizacion(anclaDia3, new Date(2026, 7, 15, 12, 0, 0)); // 15-ago
    expect(dias).toBe(12);
    expect(calcularPenalizacion(150_000, dias)).toBe(60_000);
  });

  it("timing-independiente: 12 días sea la nueva fecha en julio o en agosto", () => {
    const diasJul = calcularDiasPenalizacion(anclaDia3, new Date(2026, 6, 15, 12, 0, 0)); // 15-jul
    const diasAgo = calcularDiasPenalizacion(anclaDia3, new Date(2026, 7, 15, 12, 0, 0)); // 15-ago
    expect(diasJul).toBe(12);
    expect(diasAgo).toBe(12);
  });

  it("adelantar el día de pago (día 15 → día 5) no genera corrimiento → 0", () => {
    const anclaDia15 = new Date(2026, 0, 15, 12, 0, 0);
    expect(calcularDiasPenalizacion(anclaDia15, new Date(2026, 7, 5, 12, 0, 0))).toBe(0);
  });

  it("ajuste fin de mes: ancla día 31 → nueva día 15 en febrero = 0 (adelanta)", () => {
    // anclaEnMesDe(31, feb) = 28-feb → nueva 15-feb adelanta → 0
    const anclaDia31 = new Date(2026, 0, 31, 12, 0, 0);
    expect(calcularDiasPenalizacion(anclaDia31, new Date(2026, 1, 15, 12, 0, 0))).toBe(0);
  });
});

describe("calcularPenalizacion", () => {
  it("RN-004: monto ÷ 30 × días de atraso", () => {
    expect(calcularPenalizacion(300_000, 10)).toBe(100_000); // 300k/30 = 10k/día × 10 = 100k
    expect(calcularPenalizacion(150_000, 5)).toBe(25_000); // 150k/30 = 5k/día × 5 = 25k
  });

  it("0 días → 0 penalización", () => {
    expect(calcularPenalizacion(300_000, 0)).toBe(0);
  });
});
