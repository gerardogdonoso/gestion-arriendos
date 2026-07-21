// Tests de recaudación — DA-014, DA-015, DA-016
// Foco: qué pasa con una BAJA que se fue con abono parcial.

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
    fechaBaja: new Date(2026, 6, 17, 12, 0, 0), // se fue el 17-jul
    updatedAt: new Date(2026, 6, 17, 12, 0, 0),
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

  it("un mes anterior que quedó debiendo SÍ se sigue esperando", () => {
    // Se fue en julio debiendo junio (sin pago): junio sigue como deuda real.
    const arr = base({ estado: "baja", pagosMensuales: [{ mes: 7, monto: 80_000 }] });
    const jun = mesDe(computarRecaudacion([arr], 2026, HOY), 6);

    expect(jun.recaudado).toBe(0);
    expect(jun.pendiente).toBe(150_000);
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

describe("computarRecaudacion — el día de la baja no cambia la contabilidad", () => {
  it("irse el ÚLTIMO día del mes trata el mes igual que irse a mitad de mes", () => {
    // Bug: al comparar el timestamp exacto de salida contra el fin de mes,
    // irse el último día (a mediodía) dejaba la deuda de ese mes como esperada,
    // mientras que irse cualquier otro día la borraba. Debe dar lo mismo.
    const jun15 = base({ estado: "baja", fechaBaja: new Date(2026, 5, 15, 12, 0, 0), pagosMensuales: [] });
    const jun30 = base({ estado: "baja", fechaBaja: new Date(2026, 5, 30, 12, 0, 0), pagosMensuales: [] });

    const j15 = mesDe(computarRecaudacion([jun15], 2026, HOY), 6); // HOY = 19-jul
    const j30 = mesDe(computarRecaudacion([jun30], 2026, HOY), 6);

    expect(j30.pendiente).toBe(j15.pendiente);
    expect(j30.pendiente).toBe(0); // se fue: el mes de salida no se espera
    expect(j30.detalle).toHaveLength(0);
  });
});

describe("computarRecaudacion — fechaBaja congela el histórico", () => {
  it("editar una baja meses después NO revive deuda de meses ya cerrados", () => {
    // Se fue el 17-jul. En octubre se corrige su teléfono → updatedAt salta a octubre.
    // Con fechaBaja fija, agosto y septiembre siguen sin esperarse.
    // (Antes, con updatedAt, reaparecían $150.000 por mes de deuda fantasma.)
    const arr = base({
      estado: "baja",
      fechaBaja: new Date(2026, 6, 17, 12, 0, 0),
      updatedAt: new Date(2026, 9, 5, 12, 0, 0), // edición en octubre
      pagosMensuales: [{ mes: 7, monto: 80_000 }],
    });
    const r = computarRecaudacion([arr], 2026, new Date(2026, 10, 1, 12, 0, 0)); // nov

    expect(mesDe(r, 8).pendiente).toBe(0);
    expect(mesDe(r, 9).pendiente).toBe(0);
    expect(mesDe(r, 7).recaudado).toBe(80_000); // el cierre de julio se mantiene
  });

  it("baja antigua sin fechaBaja: cae a updatedAt (comportamiento previo)", () => {
    const arr = base({
      estado: "baja",
      fechaBaja: null,
      updatedAt: new Date(2026, 6, 17, 12, 0, 0),
      pagosMensuales: [{ mes: 7, monto: 80_000 }],
    });
    const r = computarRecaudacion([arr], 2026, new Date(2026, 8, 10, 12, 0, 0)); // sep

    expect(mesDe(r, 8).pendiente).toBe(0);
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
