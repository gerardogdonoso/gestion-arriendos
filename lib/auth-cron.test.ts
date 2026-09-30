// Tests de la autorización del cron — G-11 (endpoint cerrado si falta el secreto)

import { afterEach, describe, expect, it, vi } from "vitest";
import { esCronAutorizado } from "./auth-cron";

const pedido = (autorizacion?: string) =>
  new Request("https://arriendos.example.com/api/push/cron", {
    headers: autorizacion === undefined ? {} : { authorization: autorizacion },
  });

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("esCronAutorizado", () => {
  it("acepta el secreto correcto en formato Bearer", () => {
    vi.stubEnv("CRON_SECRET", "s3creto-largo");

    expect(esCronAutorizado(pedido("Bearer s3creto-largo"))).toBe(true);
  });

  it.each([
    ["sin cabecera", undefined],
    ["secreto equivocado", "Bearer otro-secreto"],
    ["sin la palabra Bearer", "s3creto-largo"],
    ["vacío", ""],
    ["secreto con letra de más", "Bearer s3creto-largoX"],
  ])("rechaza: %s", (_motivo, cabecera) => {
    vi.stubEnv("CRON_SECRET", "s3creto-largo");

    expect(esCronAutorizado(pedido(cabecera))).toBe(false);
  });

  it("si CRON_SECRET no está configurado, queda CERRADO aunque el pedido traiga 'Bearer '", () => {
    vi.stubEnv("CRON_SECRET", "");
    vi.spyOn(console, "error").mockImplementation(() => {});

    expect(esCronAutorizado(pedido("Bearer "))).toBe(false);
    expect(esCronAutorizado(pedido())).toBe(false);
  });
});
