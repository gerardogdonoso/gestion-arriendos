// Tests del aviso "venció el plazo de pago" — AL-009, RN-019, RN-020, CA-007

import { describe, expect, it } from "vitest";
import {
  construirAviso,
  plazosVencidosRecientes,
  type ArrendatarioParaAviso,
} from "./avisos";

// 12:00 UTC = 08:00-09:00 en Chile: el mismo día calendario en Chile y en UTC.
const dia = (anio: number, mes: number, d: number) => new Date(Date.UTC(anio, mes - 1, d, 12, 0, 0));

const pagados = (anio: number, meses: number[]) => meses.map((mes) => ({ mes, anio }));

function arr(over: Partial<ArrendatarioParaAviso> = {}): ArrendatarioParaAviso {
  return {
    id: 20,
    nombre: "Daniel",
    piso: 1,
    habitacion: 15,
    estado: "activo",
    fechaEntrada: dia(2026, 1, 4),
    fechaPagoVig: 4,
    pagosMensuales: pagados(2026, [1, 2, 3, 4, 5, 6, 7, 8]), // pagó enero-agosto
    ...over,
  };
}

describe("plazosVencidosRecientes — cuándo se avisa", () => {
  it("avisa el día en que llega el día de pago sin pago confirmado (el mismo día en que se pone rojo)", () => {
    const r = plazosVencidosRecientes([arr()], dia(2026, 9, 4), []);

    expect(r).toEqual([
      { arrendatarioId: 20, nombre: "Daniel", piso: 1, habitacion: 15, mes: 9, anio: 2026 },
    ]);
  });

  it("NO avisa antes: el día anterior al vencimiento todavía no está en rojo", () => {
    expect(plazosVencidosRecientes([arr()], dia(2026, 9, 3), [])).toEqual([]);
  });

  it("NO avisa si el mes ya está pagado", () => {
    const pagoSep = arr({ pagosMensuales: pagados(2026, [1, 2, 3, 4, 5, 6, 7, 8, 9]) });

    expect(plazosVencidosRecientes([pagoSep], dia(2026, 9, 4), [])).toEqual([]);
  });

  it("si falló la corrida del día 4, todavía avisa el 5 y el 6, pero no el 7 (RN-020)", () => {
    expect(plazosVencidosRecientes([arr()], dia(2026, 9, 5), [])).toHaveLength(1);
    expect(plazosVencidosRecientes([arr()], dia(2026, 9, 6), [])).toHaveLength(1);
    expect(plazosVencidosRecientes([arr()], dia(2026, 9, 7), [])).toHaveLength(0);
  });

  it("el margen se puede acotar: con 0 días solo avisa el mismo día", () => {
    expect(plazosVencidosRecientes([arr()], dia(2026, 9, 4), [], 0)).toHaveLength(1);
    expect(plazosVencidosRecientes([arr()], dia(2026, 9, 5), [], 0)).toHaveLength(0);
  });
});

describe("plazosVencidosRecientes — una sola vez por plazo (RN-019)", () => {
  it("si ya se avisó ese mes, no repite aunque la persona siga debiendo", () => {
    const yaAvisado = [{ arrendatarioId: 20, mes: 9, anio: 2026 }];

    expect(plazosVencidosRecientes([arr()], dia(2026, 9, 4), yaAvisado)).toEqual([]);
    expect(plazosVencidosRecientes([arr()], dia(2026, 9, 5), yaAvisado)).toEqual([]);
    expect(plazosVencidosRecientes([arr()], dia(2026, 9, 6), yaAvisado)).toEqual([]);
  });

  it("un aviso de otra persona no bloquea a esta", () => {
    const deOtro = [{ arrendatarioId: 99, mes: 9, anio: 2026 }];

    expect(plazosVencidosRecientes([arr()], dia(2026, 9, 4), deOtro)).toHaveLength(1);
  });

  it("un mes nuevo sin pago SÍ vuelve a avisar, aunque ya estuviera en rojo por el mes anterior", () => {
    // Debe agosto (ya avisado el 4-ago). Llega el 4-sep: vence septiembre → nuevo aviso.
    const debeAgosto = arr({ pagosMensuales: pagados(2026, [1, 2, 3, 4, 5, 6, 7]) });
    const yaAvisado = [{ arrendatarioId: 20, mes: 8, anio: 2026 }];

    const r = plazosVencidosRecientes([debeAgosto], dia(2026, 9, 4), yaAvisado);

    expect(r.map((p) => p.mes)).toEqual([9]);
  });
});

describe("plazosVencidosRecientes — nunca avisa el pasado (RN-020)", () => {
  it("al activar los avisos NO llegan plazos viejos: solo lo que venció hoy o hace 2 días", () => {
    // Debe julio y agosto; hoy 20-ago. Los plazos del 4-jul y 4-ago ya son antiguos.
    const debeDos = arr({ pagosMensuales: pagados(2026, [1, 2, 3, 4, 5, 6]) });

    expect(plazosVencidosRecientes([debeDos], dia(2026, 8, 20), [])).toEqual([]);
  });

  it("no avisa a quien está dado de baja", () => {
    expect(plazosVencidosRecientes([arr({ estado: "baja" })], dia(2026, 9, 4), [])).toEqual([]);
  });

  it("no avisa un plazo que venció antes de que la persona entrara", () => {
    // Entró el 5-sep con día de pago 4: el plazo del 4-sep fue un día antes de su entrada.
    // Al día siguiente (6-sep) ese plazo aún está dentro del margen de 2 días, así que solo
    // la regla "no avisar lo anterior a la entrada" impide el aviso.
    const nueva = arr({ fechaEntrada: dia(2026, 9, 5), pagosMensuales: [] });

    expect(plazosVencidosRecientes([nueva], dia(2026, 9, 6), [])).toEqual([]);
  });

  it("sí avisa si el plazo vence el mismo día de su entrada y no hay pago", () => {
    const entraElDiaDePago = arr({ fechaEntrada: dia(2026, 9, 4), pagosMensuales: [] });

    expect(plazosVencidosRecientes([entraElDiaDePago], dia(2026, 9, 5), [])).toHaveLength(1);
  });

  it("alta con abono parcial (D-09): el mes de entrada queda sin PagoMensual, así que a la mañana siguiente avisa UNA vez", () => {
    // Consecuencia aceptada por el dueño (2026-10-05): el plazo era el día de entrada y faltan $50.000.
    const parcialHoy = arr({ fechaEntrada: dia(2026, 10, 5), fechaPagoVig: 5, pagosMensuales: pagados(2026, []) });

    const manana = plazosVencidosRecientes([parcialHoy], dia(2026, 10, 6), []);
    expect(manana.map((p) => [p.mes, p.anio])).toEqual([[10, 2026]]);

    const yaAvisado = [{ arrendatarioId: parcialHoy.id, mes: 10, anio: 2026 }];
    expect(plazosVencidosRecientes([parcialHoy], dia(2026, 10, 7), yaAvisado)).toEqual([]);
  });
});

describe("plazosVencidosRecientes — bordes de calendario y hora de Chile", () => {
  it("día de pago 31 en febrero: el rojo llega el 1-mar (como en la grilla), no el 3-mar", () => {
    // 2026 no es bisiesto: febrero tiene 28 días. Debe febrero.
    const dia31 = arr({ fechaPagoVig: 31, fechaEntrada: dia(2025, 1, 31), pagosMensuales: pagados(2026, [1]) });

    expect(plazosVencidosRecientes([dia31], dia(2026, 2, 28), [])).toEqual([]); // aún no
    const r = plazosVencidosRecientes([dia31], dia(2026, 3, 1), []);
    expect(r.map((p) => [p.mes, p.anio])).toEqual([[2, 2026]]);
  });

  it("día de pago 31 en un mes de 31 días: vence el 31", () => {
    const dia31 = arr({ fechaPagoVig: 31, fechaEntrada: dia(2025, 1, 31), pagosMensuales: [] });

    const r = plazosVencidosRecientes([dia31], dia(2026, 1, 31), []);
    expect(r.map((p) => [p.mes, p.anio])).toEqual([[1, 2026]]);
  });

  it("cruce de año: el plazo del 31-dic se avisa el 2-ene", () => {
    const dia31 = arr({ fechaPagoVig: 31, fechaEntrada: dia(2025, 1, 31), pagosMensuales: [] });

    const r = plazosVencidosRecientes([dia31], dia(2027, 1, 2), []);
    expect(r.map((p) => [p.mes, p.anio])).toEqual([[12, 2026]]);
  });

  it("usa el día de CHILE, no el de UTC: a las 22:30 del 4-jul en Chile todavía no vence el día 5", () => {
    const paga5 = arr({ fechaPagoVig: 5, pagosMensuales: pagados(2026, [1, 2, 3, 4, 5, 6]) });
    const aun4EnChile = new Date("2026-07-05T02:30:00Z"); // 4-jul 22:30 en Chile (UTC-4), 5-jul en UTC
    const ya5EnChile = new Date("2026-07-05T04:30:00Z"); // 5-jul 00:30 en Chile

    expect(plazosVencidosRecientes([paga5], aun4EnChile, [])).toEqual([]);
    expect(plazosVencidosRecientes([paga5], ya5EnChile, [])).toHaveLength(1);
  });

  it("con varias personas devuelve solo las que vencen, cada una por separado", () => {
    const vencePronto = arr({ id: 1, nombre: "Ana", habitacion: 3, fechaPagoVig: 4 });
    const venceDespues = arr({ id: 2, nombre: "Beto", habitacion: 4, fechaPagoVig: 20 });
    const yaPago = arr({ id: 3, nombre: "Carla", habitacion: 5, fechaPagoVig: 4, pagosMensuales: pagados(2026, [1, 2, 3, 4, 5, 6, 7, 8, 9]) });
    const tambienVence = arr({ id: 4, nombre: "Dario", habitacion: 6, fechaPagoVig: 4 });

    const r = plazosVencidosRecientes([vencePronto, venceDespues, yaPago, tambienVence], dia(2026, 9, 4), []);

    expect(r.map((p) => p.arrendatarioId)).toEqual([1, 4]);
  });
});

describe("construirAviso — texto de la notificación", () => {
  const plazo = { arrendatarioId: 20, nombre: "Daniel", piso: 1, habitacion: 15, mes: 9, anio: 2026 };

  it("dice quién, dónde y qué mes, y abre la ficha de esa persona", () => {
    const a = construirAviso(plazo);

    expect(a.titulo).toBe("Venció el plazo de pago");
    expect(a.cuerpo).toBe("Daniel · Hab. 15 (piso 1). Sin pago confirmado de septiembre.");
    expect(a.url).toBe("/arrendatarios/20");
  });

  it("no lleva montos ni teléfono (se ve en la pantalla de bloqueo)", () => {
    const a = construirAviso(plazo);

    expect(`${a.titulo} ${a.cuerpo}`).not.toMatch(/\$|\d{8,}/);
  });

  it("el tag es único por persona y mes, para no duplicar en el teléfono", () => {
    expect(construirAviso(plazo).tag).toBe("vencido-20-2026-9");
    expect(construirAviso({ ...plazo, mes: 10 }).tag).not.toBe(construirAviso(plazo).tag);
  });
});
