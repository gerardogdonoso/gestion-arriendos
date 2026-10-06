// Tests del alta — RN-015, RN-018, CA-002, CA-008, D-01 (backfill), D-09
// Fechas a las 12:00 UTC: el mismo día calendario en Chile y en UTC (como guarda la ruta).

import { describe, expect, it } from "vitest";
import { mesEntrada, mesesBackfill, planAlta } from "./alta";
import { abonosDelCiclo } from "./abonos";

const dia = (anio: number, mes: number, d: number, h = 12) => new Date(Date.UTC(anio, mes - 1, d, h, 0, 0));

const ENTRADA = dia(2026, 10, 5);
const AHORA = new Date("2026-10-05T18:30:00Z");

const completo = (over: Partial<Parameters<typeof planAlta>[0]> = {}) =>
  planAlta({ estado: "completo", primerPagoMonto: 150_000, monto: 150_000, fechaEntrada: ENTRADA, diaPago: 5, hoy: AHORA, ahora: AHORA, ...over });

const parcial = (over: Partial<Parameters<typeof planAlta>[0]> = {}) =>
  planAlta({ estado: "parcial", primerPagoMonto: 100_000, monto: 150_000, fechaEntrada: ENTRADA, diaPago: 5, hoy: AHORA, ahora: AHORA, ...over });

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
  it("guarda el abono por el monto completo con la fecha de entrada y confirma el mes de entrada", () => {
    const plan = completo();

    expect(plan.abonoInicial).toMatchObject({ monto: 150_000, fechaAbono: ENTRADA, createdAt: AHORA });
    expect(plan.confirmarMesEntrada).toMatchObject({ mes: 10, anio: 2026, monto: 150_000 });
    expect(plan.backfill).toEqual([]);
  });

  it("registro histórico: el mes de entrada y los intermedios quedan confirmados por el arriendo completo", () => {
    const plan = completo({ fechaEntrada: dia(2026, 7, 10), diaPago: 10 });

    expect(plan.confirmarMesEntrada).toMatchObject({ mes: 7, anio: 2026, monto: 150_000 });
    expect(plan.backfill.map((b) => [b.mes, b.monto])).toEqual([[8, 150_000], [9, 150_000]]);
    for (const b of plan.backfill) expect(b.confirmadoEn.getTime()).toBeLessThanOrEqual(AHORA.getTime());
  });

  it("no modifica sus argumentos", () => {
    const entrada = dia(2026, 10, 5);
    const copia = new Date(entrada);
    completo({ fechaEntrada: entrada });
    expect(entrada.getTime()).toBe(copia.getTime());
  });

  it("B-006: el abono inicial y la confirmación comparten el mismo instante, así el abono NO vuelve a contar en el ciclo siguiente", () => {
    const plan = completo();

    expect(plan.confirmarMesEntrada!.confirmadoEn.getTime()).toBe(plan.abonoInicial.createdAt.getTime());
    expect(abonosDelCiclo([plan.abonoInicial], [plan.confirmarMesEntrada!])).toEqual([]);
  });

  it("entrada futura (aún no llega): la confirmación lleva la hora del registro, no una fecha futura", () => {
    const plan = completo({ fechaEntrada: dia(2026, 11, 2), diaPago: 2 });

    expect(plan.confirmarMesEntrada).toMatchObject({ mes: 11, anio: 2026, confirmadoEn: AHORA });
    // Un abono registrado después del alta sí entra al ciclo.
    const abonoPosterior = { monto: 10_000, createdAt: new Date(AHORA.getTime() + 24 * 3600 * 1000) };
    expect(abonosDelCiclo([abonoPosterior], [plan.confirmarMesEntrada!])).toHaveLength(1);
  });
});

describe("planAlta — abono parcial (B-005: antes confirmaba el mes con el monto parcial)", () => {
  it("guarda el abono por lo recibido y deja el mes de entrada SIN confirmar", () => {
    const plan = parcial();

    expect(plan.abonoInicial).toMatchObject({ monto: 100_000, fechaAbono: ENTRADA, createdAt: AHORA });
    expect(plan.confirmarMesEntrada).toBeNull();
    expect(plan.backfill).toEqual([]);
  });

  it("el abono parcial queda en el ciclo: la ficha muestra $100.000 / $150.000 y «+ Abono» acepta los 50.000 que faltan", () => {
    const plan = parcial();
    const pagos = [...(plan.confirmarMesEntrada ? [plan.confirmarMesEntrada] : []), ...plan.backfill];

    expect(abonosDelCiclo([plan.abonoInicial], pagos).reduce((s, a) => s + a.monto, 0)).toBe(100_000);
  });

  it("entró el 28-sep con día de pago 28 y se registra el 5-oct: parcial permitido, septiembre queda abierto", () => {
    const plan = parcial({ fechaEntrada: dia(2026, 9, 28), diaPago: 28 });

    expect(plan.confirmarMesEntrada).toBeNull();
    expect(plan.backfill).toEqual([]);
  });
});

describe("planAlta × abonosDelCiclo", () => {
  it("el abono de un registro histórico completo queda fuera del ciclo", () => {
    const plan = completo({ fechaEntrada: dia(2026, 7, 10), diaPago: 10 });
    const pagos = [plan.confirmarMesEntrada!, ...plan.backfill];

    // El corte es el máximo confirmadoEn: el del mes de entrada (= ahora = createdAt del abono).
    // Los cortes del backfill son fechas pasadas y no mandan.
    expect(abonosDelCiclo([plan.abonoInicial], pagos)).toEqual([]);
  });
});
