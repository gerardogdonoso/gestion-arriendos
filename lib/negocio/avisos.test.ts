// Tests del aviso "venció el plazo de pago" — AL-009, RN-019, RN-020, CA-007

import { describe, expect, it } from "vitest";
import {
  compromisosDePagoRecientes,
  construirAviso,
  construirAvisoCompromiso,
  plazosVencidosRecientes,
  type ArrendatarioParaAviso,
  type ArrendatarioParaCompromiso,
  type ProrrogaParaAviso,
  ventanaDeCompromisos,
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

// ---------------------------------------------------------------------------------------
// Compromiso de pago — AL-010, RN-022, CA-009
// ---------------------------------------------------------------------------------------

// Hora de registro de las prórrogas de los tests: 6-oct, a media mañana en Chile.
const registrada = (d: number, hora = 15) => new Date(Date.UTC(2026, 9, d, hora, 0, 0));

function prorroga(over: Partial<ProrrogaParaAviso> = {}): ProrrogaParaAviso {
  return {
    id: 1,
    tipo: "temporal",
    nuevaFechaPago: dia(2026, 10, 20), // "se comprometió a pagar el 20 de octubre"
    createdAt: registrada(6),
    ...over,
  };
}

function conCompromiso(over: Partial<ArrendatarioParaCompromiso> = {}): ArrendatarioParaCompromiso {
  return {
    id: 20,
    nombre: "Daniel",
    piso: 1,
    habitacion: 15,
    estado: "activo",
    pagosMensuales: pagados(2026, [1, 2, 3, 4, 5, 6, 7, 8, 9]), // al día hasta septiembre; octubre sin pagar
    prorrogas: [prorroga()],
    ...over,
  };
}

describe("compromisosDePagoRecientes — cuándo se avisa", () => {
  it("avisa el día comprometido si el mes sigue sin pago confirmado", () => {
    const r = compromisosDePagoRecientes([conCompromiso()], dia(2026, 10, 20), []);

    expect(r).toEqual([
      {
        prorrogaId: 1,
        arrendatarioId: 20,
        nombre: "Daniel",
        piso: 1,
        habitacion: 15,
        dia: 20,
        mes: 10,
        anio: 2026,
      },
    ]);
  });

  it("NO avisa antes: el día anterior todavía no llega la fecha comprometida", () => {
    expect(compromisosDePagoRecientes([conCompromiso()], dia(2026, 10, 19), [])).toEqual([]);
  });

  it("CB-014: NO avisa si el mes de la fecha ya está pagado (pagó antes de la mañana del día comprometido)", () => {
    const pagoOct = conCompromiso({ pagosMensuales: pagados(2026, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]) });

    expect(compromisosDePagoRecientes([pagoOct], dia(2026, 10, 20), [])).toEqual([]);
  });

  it("el mismo mes de otro año no cuenta como pago", () => {
    const pagoOtroAnio = conCompromiso({ pagosMensuales: [{ mes: 10, anio: 2025 }] });

    expect(compromisosDePagoRecientes([pagoOtroAnio], dia(2026, 10, 20), [])).toHaveLength(1);
  });

  it("CB-012: si falló la corrida del día 20 (o se registró ese día tras el cron), todavía avisa el 21 y el 22, pero no el 23 (mismo margen que RN-020)", () => {
    expect(compromisosDePagoRecientes([conCompromiso()], dia(2026, 10, 21), [])).toHaveLength(1);
    expect(compromisosDePagoRecientes([conCompromiso()], dia(2026, 10, 22), [])).toHaveLength(1);
    expect(compromisosDePagoRecientes([conCompromiso()], dia(2026, 10, 23), [])).toHaveLength(0);
  });

  it("el margen se puede acotar: con 0 días solo avisa el mismo día", () => {
    expect(compromisosDePagoRecientes([conCompromiso()], dia(2026, 10, 20), [], 0)).toHaveLength(1);
    expect(compromisosDePagoRecientes([conCompromiso()], dia(2026, 10, 21), [], 0)).toHaveLength(0);
  });

  it("nunca avisa el pasado: una prórroga de hace semanas no genera aviso al activar la función", () => {
    const vieja = conCompromiso({ prorrogas: [prorroga({ nuevaFechaPago: dia(2026, 9, 10) })] });

    expect(compromisosDePagoRecientes([vieja], dia(2026, 10, 20), [])).toEqual([]);
  });
});

describe("compromisosDePagoRecientes — una sola vez por prórroga (RN-022)", () => {
  it("si ya se avisó esa prórroga, no repite aunque la persona siga sin pagar", () => {
    const yaAvisado = [{ prorrogaId: 1 }];

    expect(compromisosDePagoRecientes([conCompromiso()], dia(2026, 10, 20), yaAvisado)).toEqual([]);
    expect(compromisosDePagoRecientes([conCompromiso()], dia(2026, 10, 21), yaAvisado)).toEqual([]);
    expect(compromisosDePagoRecientes([conCompromiso()], dia(2026, 10, 22), yaAvisado)).toEqual([]);
  });

  it("el aviso de otra prórroga no bloquea a esta", () => {
    expect(compromisosDePagoRecientes([conCompromiso()], dia(2026, 10, 20), [{ prorrogaId: 99 }])).toHaveLength(1);
  });
});

describe("compromisosDePagoRecientes — quién NO recibe aviso", () => {
  it("no avisa a quien está dado de baja", () => {
    expect(compromisosDePagoRecientes([conCompromiso({ estado: "baja" })], dia(2026, 10, 20), [])).toEqual([]);
  });

  it("una prórroga PERMANENTE no genera aviso de compromiso (solo la temporal es un compromiso de un día)", () => {
    const permanente = conCompromiso({ prorrogas: [prorroga({ tipo: "permanente" })] });

    expect(compromisosDePagoRecientes([permanente], dia(2026, 10, 20), [])).toEqual([]);
  });

  it("una persona sin prórrogas no genera nada", () => {
    expect(compromisosDePagoRecientes([conCompromiso({ prorrogas: [] })], dia(2026, 10, 20), [])).toEqual([]);
  });
});

describe("compromisosDePagoRecientes — prórroga reemplazada por otra posterior", () => {
  it("CB-013: si cambió la fecha (otra temporal del mismo mes, posterior), el 20 NO avisa y el 25 sí", () => {
    const cambio = conCompromiso({
      prorrogas: [
        prorroga({ id: 1, nuevaFechaPago: dia(2026, 10, 20), createdAt: registrada(6) }),
        prorroga({ id: 2, nuevaFechaPago: dia(2026, 10, 25), createdAt: registrada(15) }),
      ],
    });

    expect(compromisosDePagoRecientes([cambio], dia(2026, 10, 20), [])).toEqual([]);
    const el25 = compromisosDePagoRecientes([cambio], dia(2026, 10, 25), []);
    expect(el25.map((c) => [c.prorrogaId, c.dia])).toEqual([[2, 25]]);
  });

  it("el orden en que viene la lista no importa: gana la registrada después", () => {
    const alReves = conCompromiso({
      prorrogas: [
        prorroga({ id: 2, nuevaFechaPago: dia(2026, 10, 25), createdAt: registrada(15) }),
        prorroga({ id: 1, nuevaFechaPago: dia(2026, 10, 20), createdAt: registrada(6) }),
      ],
    });

    expect(compromisosDePagoRecientes([alReves], dia(2026, 10, 20), [])).toEqual([]);
  });

  it("con la misma hora de registro gana la de id mayor", () => {
    const empate = conCompromiso({
      prorrogas: [
        prorroga({ id: 1, nuevaFechaPago: dia(2026, 10, 20), createdAt: registrada(6) }),
        prorroga({ id: 2, nuevaFechaPago: dia(2026, 10, 25), createdAt: registrada(6) }),
      ],
    });

    expect(compromisosDePagoRecientes([empate], dia(2026, 10, 20), [])).toEqual([]);
    expect(compromisosDePagoRecientes([empate], dia(2026, 10, 25), [])).toHaveLength(1);
  });

  it("una prórroga PERMANENTE registrada después también reemplaza al compromiso", () => {
    const luegoPermanente = conCompromiso({
      prorrogas: [
        prorroga({ id: 1, createdAt: registrada(6) }),
        prorroga({ id: 2, tipo: "permanente", nuevaFechaPago: dia(2026, 10, 25), createdAt: registrada(10) }),
      ],
    });

    expect(compromisosDePagoRecientes([luegoPermanente], dia(2026, 10, 20), [])).toEqual([]);
  });

  it("una permanente registrada ANTES no pisa al compromiso posterior", () => {
    const permanenteVieja = conCompromiso({
      prorrogas: [
        prorroga({ id: 1, tipo: "permanente", nuevaFechaPago: dia(2026, 8, 25), createdAt: registrada(1) }),
        prorroga({ id: 2, createdAt: registrada(6) }),
      ],
    });

    expect(compromisosDePagoRecientes([permanenteVieja], dia(2026, 10, 20), [])).toHaveLength(1);
  });

  it("gana la REGISTRADA después, no la de fecha mayor: cambiar a una fecha más cercana deja viva solo la nueva (CB-013)", () => {
    const adelanto = conCompromiso({
      prorrogas: [
        prorroga({ id: 1, nuevaFechaPago: dia(2026, 10, 25), createdAt: registrada(6) }),
        prorroga({ id: 2, nuevaFechaPago: dia(2026, 10, 20), createdAt: registrada(10) }),
      ],
    });

    expect(compromisosDePagoRecientes([adelanto], dia(2026, 10, 20), []).map((c) => c.prorrogaId)).toEqual([2]);
    expect(compromisosDePagoRecientes([adelanto], dia(2026, 10, 25), [])).toEqual([]); // la del 25 quedó reemplazada
  });

  it("una temporal posterior del mismo mes pero de OTRO año no reemplaza", () => {
    const otroAnio = conCompromiso({
      prorrogas: [
        prorroga({ id: 1, nuevaFechaPago: dia(2026, 10, 20), createdAt: registrada(6) }),
        prorroga({ id: 2, nuevaFechaPago: dia(2027, 10, 25), createdAt: registrada(10) }),
      ],
    });

    expect(compromisosDePagoRecientes([otroAnio], dia(2026, 10, 20), []).map((c) => c.prorrogaId)).toEqual([1]);
  });

  it("una permanente posterior reemplaza al compromiso sin importar el mes de su fecha", () => {
    const permanenteLejana = conCompromiso({
      prorrogas: [
        prorroga({ id: 1, createdAt: registrada(6) }),
        prorroga({ id: 2, tipo: "permanente", nuevaFechaPago: dia(2026, 12, 3), createdAt: registrada(10) }),
      ],
    });

    expect(compromisosDePagoRecientes([permanenteLejana], dia(2026, 10, 20), [])).toEqual([]);
  });

  it("una temporal posterior de OTRO mes no reemplaza al compromiso de octubre", () => {
    const otroMes = conCompromiso({
      prorrogas: [
        prorroga({ id: 1, nuevaFechaPago: dia(2026, 10, 20), createdAt: registrada(6) }),
        prorroga({ id: 2, nuevaFechaPago: dia(2026, 11, 5), createdAt: registrada(15) }),
      ],
    });

    const r = compromisosDePagoRecientes([otroMes], dia(2026, 10, 20), []);
    expect(r.map((c) => c.prorrogaId)).toEqual([1]);
  });

  it("la prórroga de OTRA persona no reemplaza esta", () => {
    const ana = conCompromiso({ id: 3, nombre: "Ana", habitacion: 3, prorrogas: [prorroga({ id: 5, createdAt: registrada(15) })] });
    const daniel = conCompromiso({ prorrogas: [prorroga({ id: 1, createdAt: registrada(6) })] });

    const r = compromisosDePagoRecientes([daniel, ana], dia(2026, 10, 20), []);
    expect(r.map((c) => c.arrendatarioId)).toEqual([20, 3]); // cada uno con su propia prórroga
  });
});

describe("compromisosDePagoRecientes — prórroga anulada (RN-023)", () => {
  it("una prórroga anulada no avisa el día comprometido", () => {
    const anulada = conCompromiso({ prorrogas: [prorroga({ anuladaEn: registrada(10) })] });

    expect(compromisosDePagoRecientes([anulada], dia(2026, 10, 20), [])).toEqual([]);
  });

  it("una prórroga posterior anulada no reemplaza a la anterior: la anterior avisa", () => {
    const conNuevaAnulada = conCompromiso({
      prorrogas: [
        prorroga({ id: 1, nuevaFechaPago: dia(2026, 10, 20), createdAt: registrada(6) }),
        prorroga({ id: 2, nuevaFechaPago: dia(2026, 10, 25), createdAt: registrada(15), anuladaEn: registrada(16) }),
      ],
    });

    expect(compromisosDePagoRecientes([conNuevaAnulada], dia(2026, 10, 20), []).map((c) => c.prorrogaId)).toEqual([1]);
    expect(compromisosDePagoRecientes([conNuevaAnulada], dia(2026, 10, 25), [])).toEqual([]);
  });
});

describe("compromisosDePagoRecientes — bordes de calendario y hora de Chile", () => {
  it("usa el día de CHILE: a las 22:30 del 19 en Chile todavía no es el 20; a las 00:30 del 20 sí", () => {
    const aun19EnChile = new Date("2026-10-20T02:30:00Z"); // 19-oct 22:30 (UTC-4) o 23:30 (UTC-3); ya es 20 en UTC
    const ya20EnChile = new Date("2026-10-20T04:30:00Z"); // 20-oct 00:30 (UTC-4) o 01:30 (UTC-3)

    expect(compromisosDePagoRecientes([conCompromiso()], aun19EnChile, [])).toEqual([]);
    expect(compromisosDePagoRecientes([conCompromiso()], ya20EnChile, [])).toHaveLength(1);
  });

  it("cruce de mes: compromiso del 31-oct avisado el 1-nov (dentro del margen) mira el pago de OCTUBRE", () => {
    const fin = conCompromiso({ prorrogas: [prorroga({ nuevaFechaPago: dia(2026, 10, 31) })] });

    const r = compromisosDePagoRecientes([fin], dia(2026, 11, 1), []);
    expect(r.map((c) => [c.dia, c.mes, c.anio])).toEqual([[31, 10, 2026]]);

    // Pagó noviembre pero no octubre: el compromiso era de octubre, sigue sin pago.
    const pagoNov = conCompromiso({
      prorrogas: [prorroga({ nuevaFechaPago: dia(2026, 10, 31) })],
      pagosMensuales: pagados(2026, [1, 2, 3, 4, 5, 6, 7, 8, 9, 11]),
    });
    expect(compromisosDePagoRecientes([pagoNov], dia(2026, 11, 1), [])).toHaveLength(1);

    // Pagó octubre: no avisa.
    const pagoOct = conCompromiso({
      prorrogas: [prorroga({ nuevaFechaPago: dia(2026, 10, 31) })],
      pagosMensuales: pagados(2026, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]),
    });
    expect(compromisosDePagoRecientes([pagoOct], dia(2026, 11, 1), [])).toEqual([]);
  });

  it("cruce de año: compromiso del 31-dic avisado el 2-ene", () => {
    const fin = conCompromiso({
      prorrogas: [prorroga({ nuevaFechaPago: dia(2026, 12, 31) })],
      pagosMensuales: pagados(2026, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]),
    });

    const r = compromisosDePagoRecientes([fin], dia(2027, 1, 2), []);
    expect(r.map((c) => [c.dia, c.mes, c.anio])).toEqual([[31, 12, 2026]]);
  });

  it("con varias personas devuelve solo las que corresponden", () => {
    const hoyVence = conCompromiso({ id: 1, nombre: "Ana", habitacion: 3, prorrogas: [prorroga({ id: 11 })] });
    const otroDia = conCompromiso({ id: 2, nombre: "Beto", habitacion: 4, prorrogas: [prorroga({ id: 12, nuevaFechaPago: dia(2026, 10, 28) })] });
    const yaPago = conCompromiso({
      id: 3,
      nombre: "Carla",
      habitacion: 5,
      prorrogas: [prorroga({ id: 13 })],
      pagosMensuales: pagados(2026, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]),
    });
    const hoyVenceTambien = conCompromiso({ id: 4, nombre: "Dario", habitacion: 6, prorrogas: [prorroga({ id: 14 })] });

    const r = compromisosDePagoRecientes([hoyVence, otroDia, yaPago, hoyVenceTambien], dia(2026, 10, 20), []);

    expect(r.map((c) => c.arrendatarioId)).toEqual([1, 4]);
  });
});

describe("ventanaDeCompromisos — el filtro grueso de la consulta nunca deja fuera lo que el filtro exacto incluye", () => {
  it("con el margen por defecto la ventana es [hoy-3, hoy+2) en días UTC (un día de holgura a cada lado)", () => {
    const { desde, hasta } = ventanaDeCompromisos(dia(2026, 10, 20));

    expect(desde).toEqual(new Date(Date.UTC(2026, 9, 17)));
    expect(hasta).toEqual(new Date(Date.UTC(2026, 9, 22)));
  });

  it("cruza bien el cambio de mes y de año", () => {
    expect(ventanaDeCompromisos(dia(2026, 11, 1)).desde).toEqual(new Date(Date.UTC(2026, 9, 29)));
    expect(ventanaDeCompromisos(dia(2027, 1, 1)).desde).toEqual(new Date(Date.UTC(2026, 11, 29)));
    expect(ventanaDeCompromisos(dia(2028, 2, 28)).hasta).toEqual(new Date(Date.UTC(2028, 2, 1))); // 2028 es bisiesto
  });

  it("propiedad: toda prórroga que compromisosDePagoRecientes avisaría cae dentro de la ventana, a cualquier hora de guardado", () => {
    const horasDeGuardado = [0, 3, 9, 12, 15, 21, 23]; // UTC; la prórroga real se guarda a las 12
    const hoyes = [
      dia(2026, 10, 20),
      dia(2026, 9, 6),
      dia(2026, 11, 1),
      dia(2027, 1, 1),
      dia(2027, 3, 1),
      dia(2028, 3, 1),
      new Date("2026-10-20T02:30:00Z"), // 19-oct de noche en Chile, 20-oct en UTC
      new Date("2026-10-20T04:30:00Z"), // 20-oct de madrugada en Chile
    ];
    let avisadas = 0;

    for (const hoy of hoyes) {
      const { desde, hasta } = ventanaDeCompromisos(hoy);
      for (let delta = -6; delta <= 4; delta++) {
        for (const hora of horasDeGuardado) {
          const guardada = new Date(
            Date.UTC(hoy.getUTCFullYear(), hoy.getUTCMonth(), hoy.getUTCDate() + delta, hora)
          );
          const a = conCompromiso({ pagosMensuales: [], prorrogas: [prorroga({ nuevaFechaPago: guardada })] });
          if (compromisosDePagoRecientes([a], hoy, []).length === 1) {
            avisadas++;
            const dentro = guardada >= desde && guardada < hasta;
            expect(dentro, `hoy=${hoy.toISOString()} guardada=${guardada.toISOString()}`).toBe(true);
          }
        }
      }
    }
    expect(avisadas).toBeGreaterThan(50); // el recorrido sí ejercita casos que avisan
  });
});

describe("construirAvisoCompromiso — texto de la notificación", () => {
  const c = { prorrogaId: 7, arrendatarioId: 20, nombre: "Daniel", piso: 1, habitacion: 15, dia: 20, mes: 10, anio: 2026 };

  it("dice quién, dónde y qué día se comprometió, y abre la ficha de esa persona", () => {
    const a = construirAvisoCompromiso(c);

    expect(a.titulo).toBe("Compromiso de pago");
    expect(a.cuerpo).toBe(
      "Daniel · Hab. 15 (piso 1). Se comprometió a pagar el 20 de octubre y aún no hay pago confirmado."
    );
    expect(a.url).toBe("/arrendatarios/20");
  });

  it("no lleva montos ni teléfono (se ve en la pantalla de bloqueo, RN-021)", () => {
    const a = construirAvisoCompromiso(c);

    expect(`${a.titulo} ${a.cuerpo}`).not.toMatch(/\$|\d{8,}/);
  });

  it("el tag es único por prórroga y distinto del aviso de vencimiento, para que no se pisen en el teléfono", () => {
    expect(construirAvisoCompromiso(c).tag).toBe("compromiso-7");
    expect(construirAvisoCompromiso({ ...c, prorrogaId: 8 }).tag).not.toBe(construirAvisoCompromiso(c).tag);
    expect(construirAvisoCompromiso(c).tag).not.toBe(
      construirAviso({ arrendatarioId: 20, nombre: "Daniel", piso: 1, habitacion: 15, mes: 10, anio: 2026 }).tag
    );
  });
});
