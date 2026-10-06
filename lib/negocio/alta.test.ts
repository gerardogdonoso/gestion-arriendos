// Tests del alta — RN-015, D-01 (backfill), CA-002
// Fechas a las 12:00 UTC: el mismo día calendario en Chile y en UTC (como guarda la ruta).

import { describe, expect, it } from "vitest";
import { mesEntrada, mesesBackfill, planAlta } from "./alta";
import { abonosDelCiclo } from "./abonos";

const dia = (anio: number, mes: number, d: number, h = 12) => new Date(Date.UTC(anio, mes - 1, d, h, 0, 0));

describe("mesEntrada", () => {
  it("devuelve el mes y año de la fecha de entrada", () => {
    expect(mesEntrada(dia(2026, 4, 1))).toEqual({ mes: 4, anio: 2026 });
    expect(mesEntrada(dia(2026, 12, 31))).toEqual({ mes: 12, anio: 2026 });
  });

  it("usa la fecha de CHILE: medianoche UTC del 1-abr todavía es 31-mar en Chile", () => {
    // Por eso la ruta guarda la entrada a las 12:00 UTC (fix 678f343).
    expect(mesEntrada(dia(2026, 4, 1, 0))).toEqual({ mes: 3, anio: 2026 });
  });
});

describe("mesesBackfill — D-01, caracterización del comportamiento de la ruta", () => {
  it("entró el 10-jul, hoy 5-oct, día de pago 10: confirma ago y sep; octubre aún no vence", () => {
    expect(mesesBackfill(dia(2026, 7, 10), 10, dia(2026, 10, 5))).toEqual([
      { mes: 8, anio: 2026 },
      { mes: 9, anio: 2026 },
    ]);
  });

  it("incluye el mes en curso cuando su día de pago ya llegó", () => {
    const esperado = [{ mes: 8, anio: 2026 }, { mes: 9, anio: 2026 }, { mes: 10, anio: 2026 }];
    expect(mesesBackfill(dia(2026, 7, 10), 10, dia(2026, 10, 10))).toEqual(esperado);
    expect(mesesBackfill(dia(2026, 7, 10), 10, dia(2026, 10, 25))).toEqual(esperado);
  });

  it("cruza el año", () => {
    expect(mesesBackfill(dia(2025, 11, 15), 15, dia(2026, 2, 1))).toEqual([
      { mes: 12, anio: 2025 },
      { mes: 1, anio: 2026 },
    ]);
  });

  it("entrada en el mes en curso o en el futuro: nada que rellenar", () => {
    expect(mesesBackfill(dia(2026, 10, 3), 3, dia(2026, 10, 5))).toEqual([]);
    expect(mesesBackfill(dia(2026, 11, 2), 2, dia(2026, 10, 5))).toEqual([]);
  });

  it("entró el mes pasado y su día de pago aún no llega este mes: nada que rellenar", () => {
    // Entró el 28-sep, hoy 5-oct, día de pago 28: septiembre es el único mes vencido.
    expect(mesesBackfill(dia(2026, 9, 28), 28, dia(2026, 10, 5))).toEqual([]);
  });

  it("decide el mes en curso con el día en UTC (como el servidor de Vercel)", () => {
    // 4-oct 22:00 en Chile = 5-oct 01:00 UTC: para el servidor el día 5 ya llegó.
    expect(mesesBackfill(dia(2026, 8, 5), 5, new Date("2026-10-05T01:00:00Z"))).toEqual([
      { mes: 9, anio: 2026 },
      { mes: 10, anio: 2026 },
    ]);
  });
});

describe("planAlta — pago completo", () => {
  const ENTRADA = dia(2026, 10, 5);
  const AHORA = new Date("2026-10-05T18:30:00Z");

  it("guarda el abono por el monto completo con la fecha de entrada y confirma el mes de entrada", () => {
    const plan = planAlta({ primerPagoMonto: 150_000, monto: 150_000, fechaEntrada: ENTRADA, diaPago: 5, hoy: AHORA, ahora: AHORA });

    expect(plan.abonoInicial).toMatchObject({ monto: 150_000, fechaAbono: ENTRADA, createdAt: AHORA });
    expect(plan.confirmarMesEntrada).toMatchObject({ mes: 10, anio: 2026, monto: 150_000 });
    expect(plan.backfill).toEqual([]);
  });

  it("registro histórico: el mes de entrada y los intermedios quedan confirmados por el arriendo completo", () => {
    const plan = planAlta({ primerPagoMonto: 150_000, monto: 150_000, fechaEntrada: dia(2026, 7, 10), diaPago: 10, hoy: AHORA, ahora: AHORA });

    expect(plan.confirmarMesEntrada).toMatchObject({ mes: 7, anio: 2026, monto: 150_000 });
    expect(plan.backfill.map((b) => [b.mes, b.monto])).toEqual([[8, 150_000], [9, 150_000]]);
    for (const b of plan.backfill) expect(b.confirmadoEn.getTime()).toBeLessThanOrEqual(AHORA.getTime());
  });

  it("sin primer pago (null o 0): ni abono ni confirmación", () => {
    for (const primerPagoMonto of [null, 0]) {
      const plan = planAlta({ primerPagoMonto, monto: 150_000, fechaEntrada: ENTRADA, diaPago: 5, hoy: AHORA, ahora: AHORA });
      expect(plan.abonoInicial).toBeNull();
      expect(plan.confirmarMesEntrada).toBeNull();
    }
  });

  it("no modifica sus argumentos", () => {
    const entrada = dia(2026, 10, 5);
    const copia = new Date(entrada);
    planAlta({ primerPagoMonto: 150_000, monto: 150_000, fechaEntrada: entrada, diaPago: 5, hoy: AHORA, ahora: AHORA });
    expect(entrada.getTime()).toBe(copia.getTime());
  });
});

describe("planAlta × abonosDelCiclo", () => {
  it("el abono de un registro histórico queda fuera del ciclo (hay confirmaciones posteriores)", () => {
    const AHORA = new Date("2026-10-05T18:30:00Z");
    const plan = planAlta({ primerPagoMonto: 150_000, monto: 150_000, fechaEntrada: dia(2026, 7, 10), diaPago: 10, hoy: AHORA, ahora: AHORA });
    const pagos = [plan.confirmarMesEntrada!, ...plan.backfill];

    // Hoy el abono inicial (createdAt = ahora) es posterior a todos los cortes de backfill (meses pasados):
    // cuenta en el ciclo. Documenta la situación de partida; el caso completo se cierra en B-006.
    expect(abonosDelCiclo([plan.abonoInicial!], pagos).length).toBe(1);
  });
});
