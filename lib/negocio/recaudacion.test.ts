// Tests de recaudación — DA-014, DA-015, DA-016
// Foco: qué pasa con una BAJA: la que se fue con abono parcial y la que se fue debiendo meses.

import { describe, expect, it } from "vitest";
import { computarRecaudacion, type ArrendatarioRecaudacion } from "./recaudacion";

const HOY = new Date(2026, 6, 19, 12, 0, 0); // 19-jul-2026

function base(over: Partial<ArrendatarioRecaudacion> = {}): ArrendatarioRecaudacion {
  return {
    id: 1,
    nombre: "Marcelo",
    piso: 1,
    habitacion: 4,
    monto: 150_000,
    estado: "activo",
    fechaEntrada: new Date(2026, 0, 3, 12, 0, 0),
    fechaPagoVig: 3,
    pagosMensuales: [],
    ...over,
  };
}

const mesDe = (r: ReturnType<typeof computarRecaudacion>, mes: number) =>
  r.meses.find((m) => m.mes === mes)!;

describe("computarRecaudacion — baja con abono parcial", () => {
  it("se fue con 80.000 de 150.000: recaudado 80.000 y esperado baja a 80.000 (pendiente 0)", () => {
    const arr = base({
      estado: "baja",
      // Al dar de baja se cerró julio por lo realmente abonado.
      pagosMensuales: [{ mes: 7, monto: 80_000 }],
    });
    const jul = mesDe(computarRecaudacion([arr], 2026, HOY), 7);

    expect(jul.recaudado).toBe(80_000);
    expect(jul.pendiente).toBe(0); // ya no se espera el resto: se fue
    expect(jul.detalle[0].monto).toBe(80_000);
  });

  it("un mes ya pagado NO desaparece del histórico al dar de baja", () => {
    // Pagó julio completo el día 3 y se fue el 17: los 150.000 deben seguir contando.
    const arr = base({ estado: "baja", pagosMensuales: [{ mes: 7, monto: 150_000 }] });
    const jul = mesDe(computarRecaudacion([arr], 2026, HOY), 7);

    expect(jul.recaudado).toBe(150_000);
    expect(jul.pendiente).toBe(0);
  });

  it("meses posteriores a la salida no se esperan", () => {
    const arr = base({ estado: "baja", pagosMensuales: [{ mes: 7, monto: 80_000 }] });
    const r = computarRecaudacion([arr], 2026, new Date(2026, 8, 10, 12, 0, 0)); // sep
    const ago = mesDe(r, 8);

    expect(ago.recaudado).toBe(0);
    expect(ago.pendiente).toBe(0);
    expect(ago.detalle).toHaveLength(0);
  });

  it("un mes anterior que quedó debiendo YA NO se espera: se fue y esa plata no vuelve", () => {
    // Se fue en julio debiendo junio (sin pago). Antes junio seguía como deuda esperada;
    // el dueño decidió (29-sep-2026, caso Daniel) que dar de baja lo saca de lo esperado.
    const arr = base({ estado: "baja", pagosMensuales: [{ mes: 7, monto: 80_000 }] });
    const jun = mesDe(computarRecaudacion([arr], 2026, HOY), 6);

    expect(jun.recaudado).toBe(0);
    expect(jun.pendiente).toBe(0);
    expect(jun.detalle).toHaveLength(0);
  });
});

describe("computarRecaudacion — cambio de monto (RN-008)", () => {
  it("un mes ya pagado con el monto viejo NO queda con pendiente al subir el monto", () => {
    // Marco pagaba 100.000; cambia de habitación y ahora paga 150.000.
    // RN-008: el historial previo conserva los montos originales.
    const arr = base({ monto: 150_000, pagosMensuales: [{ mes: 6, monto: 100_000 }] });
    const jun = mesDe(computarRecaudacion([arr], 2026, HOY), 6);

    expect(jun.recaudado).toBe(100_000);
    expect(jun.pendiente).toBe(0); // el mes está pagado: no debe quedar deuda
    expect(jun.porcentaje).toBe(100);
  });
});

describe("computarRecaudacion — caso Marco: al día y se le sube el arriendo", () => {
  it("subir el arriendo no genera deuda en los meses ya pagados", () => {
    // Pagó ene-jun a 100.000 (está al día). Cambia de habitación y sube a 150.000.
    const arr = base({
      monto: 150_000,
      fechaEntrada: new Date(2026, 0, 3, 12, 0, 0),
      pagosMensuales: [1, 2, 3, 4, 5, 6].map((mes) => ({ mes, monto: 100_000 })),
    });
    const r = computarRecaudacion([arr], 2026, HOY); // HOY = 19-jul

    for (const mes of [1, 2, 3, 4, 5, 6]) {
      expect(mesDe(r, mes).pendiente).toBe(0); // sin deuda fantasma
      expect(mesDe(r, mes).recaudado).toBe(100_000); // cuenta lo realmente cobrado
    }
    // Julio (mes del cambio, aún sin pagar) sí se espera al monto NUEVO — RN-008.
    expect(mesDe(r, 7).pendiente).toBe(150_000);
  });
});

describe("computarRecaudacion — una baja no deja deuda esperada (caso Daniel, sep-2026)", () => {
  // Daniel entró el 4-ene, pagó enero-julio, no pagó agosto ni septiembre y se dio de
  // baja el 18-sep. Agosto seguía apareciendo con 150.000 "por recaudar" (B-004).
  const HOY_SEP = new Date(2026, 8, 29, 12, 0, 0); // 29-sep-2026
  const ENE_JUL = [1, 2, 3, 4, 5, 6, 7].map((mes) => ({ mes, monto: 150_000 }));
  const ENE_SEP = [1, 2, 3, 4, 5, 6, 7, 8, 9].map((mes) => ({ mes, monto: 150_000 }));

  const daniel = () =>
    base({
      id: 20,
      nombre: "Daniel",
      habitacion: 15,
      estado: "baja",
      fechaEntrada: new Date(2026, 0, 4, 12, 0, 0),
      fechaPagoVig: 4,
      pagosMensuales: ENE_JUL,
    });
  const alDia = () =>
    base({
      id: 2,
      nombre: "Al día",
      habitacion: 5,
      fechaEntrada: new Date(2026, 0, 4, 12, 0, 0),
      pagosMensuales: ENE_SEP,
    });

  it("los meses que no pagó (agosto y septiembre) no se esperan: falta por recaudar 0 y 100%", () => {
    const r = computarRecaudacion([daniel(), alDia()], 2026, HOY_SEP);

    for (const mes of [8, 9]) {
      const m = mesDe(r, mes);
      expect(m.pendiente).toBe(0);
      expect(m.porcentaje).toBe(100);
      expect(m.detalle.map((d) => d.arrendatarioId)).toEqual([2]); // Daniel no aparece
    }
  });

  it("lo que sí pagó (enero-julio) sigue contando entero en el histórico", () => {
    const r = computarRecaudacion([daniel()], 2026, HOY_SEP);

    for (const mes of [1, 2, 3, 4, 5, 6, 7]) {
      expect(mesDe(r, mes).recaudado).toBe(150_000);
      expect(mesDe(r, mes).pendiente).toBe(0);
    }
    expect(r.totalAnual).toBe(7 * 150_000);
  });

  it("solo se va la baja: un activo que también debe agosto SIGUE esperándose", () => {
    const debeAgosto = base({
      id: 3,
      nombre: "Debe agosto",
      habitacion: 6,
      fechaEntrada: new Date(2026, 0, 4, 12, 0, 0),
      pagosMensuales: ENE_JUL,
    });
    const ago = mesDe(computarRecaudacion([daniel(), debeAgosto], 2026, HOY_SEP), 8);

    expect(ago.pendiente).toBe(150_000);
    expect(ago.detalle.map((d) => d.arrendatarioId)).toEqual([3]);
  });

  it("una baja que nunca pagó no se espera en ningún mes, ni el de su salida ni los anteriores", () => {
    // Cubre B-001 (el día exacto de la baja no puede cambiar la contabilidad): el
    // cálculo ya no mira la fecha de la baja, así que ningún mes puede depender de ella.
    const nuncaPago = base({
      estado: "baja",
      fechaEntrada: new Date(2026, 0, 4, 12, 0, 0),
      pagosMensuales: [],
    });
    const r = computarRecaudacion([nuncaPago], 2026, HOY_SEP);

    for (const m of r.meses) {
      expect(m.pendiente).toBe(0);
      expect(m.detalle).toHaveLength(0);
    }
  });
});

describe("computarRecaudacion — arrendatario activo (sin regresión)", () => {
  it("mes pagado: recaudado = monto, pendiente 0", () => {
    const arr = base({ pagosMensuales: [{ mes: 7, monto: 150_000 }] });
    const jul = mesDe(computarRecaudacion([arr], 2026, HOY), 7);

    expect(jul.recaudado).toBe(150_000);
    expect(jul.pendiente).toBe(0);
    expect(jul.porcentaje).toBe(100);
  });

  it("mes impago: espera el monto completo", () => {
    const arr = base({ pagosMensuales: [] });
    const jul = mesDe(computarRecaudacion([arr], 2026, HOY), 7);

    expect(jul.recaudado).toBe(0);
    expect(jul.pendiente).toBe(150_000);
    expect(jul.detalle[0].monto).toBe(150_000);
  });

  it("no cuenta meses anteriores a la fecha de entrada", () => {
    const arr = base({ fechaEntrada: new Date(2026, 5, 1, 12, 0, 0) }); // entra en junio
    const may = mesDe(computarRecaudacion([arr], 2026, HOY), 5);

    expect(may.detalle).toHaveLength(0);
    expect(may.pendiente).toBe(0);
  });
});
