// Tests del estado de una prórroga (vigente o por qué pasó al historial).
// BRD: RN-023, RN-022, CB-013, CB-016, CB-017, CB-018 | D-12

import { describe, expect, it } from "vitest";
import {
  estadoProrroga,
  prorrogaQueLaReemplaza,
  prorrogaVigente,
  type ProrrogaParaEstado,
} from "./estado-prorroga";

/** Fecha de prórroga tal como se guarda: a mediodía UTC (mismo día en Chile). */
const dia = (anio: number, mes: number, d: number) => new Date(Date.UTC(anio, mes - 1, d, 12, 0, 0));
/** Un instante en UTC (createdAt, anuladaEn, confirmadoEn). En dic Chile es UTC-3. */
const instante = (anio: number, mes: number, d: number, hUtc: number) =>
  new Date(Date.UTC(anio, mes - 1, d, hUtc, 0, 0));

const temporal = (id: number, fecha: Date, creada: Date, extra: Partial<ProrrogaParaEstado> = {}): ProrrogaParaEstado => ({
  id,
  tipo: "temporal",
  nuevaFechaPago: fecha,
  createdAt: creada,
  anuladaEn: null,
  penalizacionPagada: false,
  ...extra,
});
const permanente = (id: number, fecha: Date, creada: Date, multaPagada = false): ProrrogaParaEstado => ({
  id,
  tipo: "permanente",
  nuevaFechaPago: fecha,
  createdAt: creada,
  anuladaEn: null,
  penalizacionPagada: multaPagada,
});

// El caso real: Benjamín se comprometió a pagar el 15-dic (prórroga #22, registrada el 5-dic).
const p22 = temporal(22, dia(2026, 12, 15), instante(2026, 12, 5, 15));

describe("estadoProrroga — temporal sin otra prórroga", () => {
  it("antes de la fecha y con el mes sin pagar: vigente", () => {
    expect(estadoProrroga(p22, [p22], [], dia(2026, 12, 5))).toEqual({ estado: "vigente" });
  });

  it("el mismo día de la fecha sigue vigente", () => {
    expect(estadoProrroga(p22, [p22], [], dia(2026, 12, 15)).estado).toBe("vigente");
  });

  it("al día siguiente, sin pago y sin otra prórroga: pasa sola al historial como «no pagó»", () => {
    expect(estadoProrroga(p22, [p22], [], dia(2026, 12, 16))).toEqual({ estado: "no_pago", por: null });
  });

  it("el día siguiente en Chile aunque en UTC siga siendo el 15 (16-dic 01:00 Chile = 04:00 UTC)", () => {
    expect(estadoProrroga(p22, [p22], [], instante(2026, 12, 16, 4)).estado).toBe("no_pago");
  });

  it("si se paga el mes, queda sin efecto: «pagada», con la fecha en que se confirmó el mes", () => {
    const confirmado = instante(2026, 12, 10, 18);
    const r = estadoProrroga(p22, [p22], [{ mes: 12, anio: 2026, confirmadoEn: confirmado }], dia(2026, 12, 11));
    expect(r).toEqual({ estado: "pagada", registradoEl: confirmado });
  });

  it("si el mes se paga después de la fecha, también termina como «pagada»", () => {
    const r = estadoProrroga(p22, [p22], [{ mes: 12, anio: 2026, confirmadoEn: instante(2026, 12, 20, 15) }], dia(2026, 12, 21));
    expect(r.estado).toBe("pagada");
  });

  it("CB-016: el mes que cuenta es el de la FECHA, no el que se debía", () => {
    // Plazo hasta el 2-nov para pagar octubre: pagar octubre no la cierra; pagar noviembre sí.
    const p = temporal(5, dia(2026, 11, 2), instante(2026, 10, 25, 15));
    const conOctubre = [{ mes: 10, anio: 2026, confirmadoEn: instante(2026, 10, 30, 15) }];
    expect(estadoProrroga(p, [p], conOctubre, dia(2026, 11, 1)).estado).toBe("vigente");
    expect(estadoProrroga(p, [p], [...conOctubre, { mes: 11, anio: 2026 }], dia(2026, 11, 1)).estado).toBe("pagada");
  });

  it("el mismo mes de otro año no cuenta como pagado", () => {
    expect(estadoProrroga(p22, [p22], [{ mes: 12, anio: 2025 }], dia(2026, 12, 5)).estado).toBe("vigente");
  });
});

describe("estadoProrroga — cuando se registra otra prórroga", () => {
  it("otra temporal del mismo mes registrada ANTES de la fecha: «reemplazada» (cambió la fecha)", () => {
    const nueva = temporal(30, dia(2026, 12, 20), instante(2026, 12, 12, 15));
    const r = estadoProrroga(p22, [p22, nueva], [], dia(2026, 12, 13));
    expect(r).toEqual({ estado: "reemplazada", por: nueva });
    expect(estadoProrroga(nueva, [p22, nueva], [], dia(2026, 12, 13)).estado).toBe("vigente");
  });

  it("registrada el MISMO día de la fecha (en Chile, aunque en UTC ya sea el día siguiente): «reemplazada»", () => {
    // 15-dic 22:00 Chile = 16-dic 01:00 UTC
    const nueva = temporal(30, dia(2026, 12, 22), instante(2026, 12, 16, 1));
    expect(estadoProrroga(p22, [p22, nueva], [], dia(2026, 12, 16)).estado).toBe("reemplazada");
  });

  it("si no cumple y se registra otra DESPUÉS de la fecha: «no pagó», con la prórroga nueva", () => {
    const nueva = temporal(30, dia(2026, 12, 22), instante(2026, 12, 17, 15));
    expect(estadoProrroga(p22, [p22, nueva], [], dia(2026, 12, 17))).toEqual({ estado: "no_pago", por: nueva });
  });

  it("la prórroga reemplazada no vuelve a «pagada» aunque después se pague el mes: la pagada es la nueva", () => {
    const nueva = temporal(30, dia(2026, 12, 22), instante(2026, 12, 17, 15));
    const pagos = [{ mes: 12, anio: 2026, confirmadoEn: instante(2026, 12, 21, 15) }];
    expect(estadoProrroga(p22, [p22, nueva], pagos, dia(2026, 12, 21)).estado).toBe("no_pago");
    expect(estadoProrroga(nueva, [p22, nueva], pagos, dia(2026, 12, 21)).estado).toBe("pagada");
  });

  it("una temporal de OTRO mes no la reemplaza (Benjamín: #21 de noviembre y #22 de diciembre)", () => {
    const p21 = temporal(21, dia(2026, 11, 20), instante(2026, 11, 10, 15));
    const pagos = [{ mes: 11, anio: 2026, confirmadoEn: instante(2026, 12, 1, 3) }];
    expect(estadoProrroga(p21, [p21, p22], pagos, dia(2026, 12, 5)).estado).toBe("pagada");
    expect(estadoProrroga(p22, [p21, p22], pagos, dia(2026, 12, 5)).estado).toBe("vigente");
  });

  it("una permanente posterior reemplaza a una temporal", () => {
    const perm = permanente(31, dia(2027, 1, 10), instante(2026, 12, 8, 15));
    expect(estadoProrroga(p22, [p22, perm], [], dia(2026, 12, 9)).estado).toBe("reemplazada");
  });

  it("con la misma hora de registro gana el id mayor", () => {
    const misma = instante(2026, 12, 5, 15);
    const a = temporal(40, dia(2026, 12, 15), misma);
    const b = temporal(41, dia(2026, 12, 18), misma);
    expect(estadoProrroga(a, [a, b], [], dia(2026, 12, 6)).estado).toBe("reemplazada");
    expect(estadoProrroga(b, [a, b], [], dia(2026, 12, 6)).estado).toBe("vigente");
  });
});

describe("estadoProrroga — anulada", () => {
  it("una prórroga anulada queda en el historial como «anulada», con su fecha", () => {
    const anulada = { ...p22, anuladaEn: instante(2026, 12, 6, 15) };
    expect(estadoProrroga(anulada, [anulada], [], dia(2026, 12, 6))).toEqual({
      estado: "anulada",
      el: instante(2026, 12, 6, 15),
    });
  });

  it("«anulada» gana aunque el mes después se pague", () => {
    const anulada = { ...p22, anuladaEn: instante(2026, 12, 6, 15) };
    expect(estadoProrroga(anulada, [anulada], [{ mes: 12, anio: 2026 }], dia(2026, 12, 7)).estado).toBe("anulada");
  });

  it("una prórroga anulada no reemplaza a la anterior: la anterior vuelve a estar vigente", () => {
    const nuevaAnulada = temporal(30, dia(2026, 12, 20), instante(2026, 12, 12, 15), {
      anuladaEn: instante(2026, 12, 12, 16),
    });
    expect(estadoProrroga(p22, [p22, nuevaAnulada], [], dia(2026, 12, 13)).estado).toBe("vigente");
  });
});

describe("estadoProrroga — permanente", () => {
  const perm = permanente(50, dia(2026, 11, 10), instante(2026, 11, 3, 15));

  it("vigente mientras la multa siga sin pagar", () => {
    expect(estadoProrroga(perm, [perm], [], dia(2026, 12, 5)).estado).toBe("vigente");
  });

  it("con la multa pagada pasa al historial", () => {
    const pagada = { ...perm, penalizacionPagada: true };
    expect(estadoProrroga(pagada, [pagada], [], dia(2026, 12, 5))).toEqual({ estado: "multa_pagada" });
  });

  it("otra permanente posterior la reemplaza", () => {
    const otra = permanente(51, dia(2026, 12, 15), instante(2026, 12, 1, 15));
    expect(estadoProrroga(perm, [perm, otra], [], dia(2026, 12, 5)).estado).toBe("reemplazada");
  });

  it("una temporal posterior NO reemplaza a una permanente", () => {
    expect(estadoProrroga(perm, [perm, p22], [], dia(2026, 12, 5)).estado).toBe("vigente");
  });
});

describe("estadoProrroga — persona dada de baja", () => {
  it("lo que seguía vigente pasa al historial como «baja»", () => {
    expect(estadoProrroga(p22, [p22], [], dia(2026, 12, 5), false)).toEqual({ estado: "baja" });
  });

  it("lo que ya estaba resuelto conserva su estado", () => {
    expect(estadoProrroga(p22, [p22], [], dia(2026, 12, 16), false).estado).toBe("no_pago");
  });
});

describe("prorrogaQueLaReemplaza", () => {
  it("devuelve la PRIMERA posterior que la reemplaza, no la última", () => {
    const b = temporal(60, dia(2026, 12, 18), instante(2026, 12, 7, 15));
    const c = temporal(61, dia(2026, 12, 20), instante(2026, 12, 9, 15));
    expect(prorrogaQueLaReemplaza(p22, [c, p22, b])?.id).toBe(60);
  });

  it("una anterior nunca reemplaza a una posterior", () => {
    const anterior = temporal(10, dia(2026, 12, 10), instante(2026, 12, 1, 15));
    expect(prorrogaQueLaReemplaza(p22, [anterior, p22])).toBeNull();
  });
});

describe("prorrogaVigente — la que muestra la grilla", () => {
  it("sin prórrogas vigentes: null", () => {
    expect(prorrogaVigente([p22], [], dia(2026, 12, 16))).toBeNull();
  });

  it("devuelve la temporal vigente", () => {
    expect(prorrogaVigente([p22], [], dia(2026, 12, 5))?.id).toBe(22);
  });

  it("si hay una temporal y una permanente vigentes, muestra la temporal", () => {
    const perm = permanente(50, dia(2026, 11, 10), instante(2026, 11, 3, 15));
    expect(prorrogaVigente([perm, p22], [], dia(2026, 12, 5))?.id).toBe(22);
  });

  it("una anulada no se muestra", () => {
    expect(prorrogaVigente([{ ...p22, anuladaEn: instante(2026, 12, 6, 15) }], [], dia(2026, 12, 7))).toBeNull();
  });
});
