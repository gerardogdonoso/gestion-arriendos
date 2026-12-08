// Cableado de PATCH /api/prorrogas/[id]/anular con la base simulada.
// BRD: RN-023, CB-018 | D-12

import { beforeEach, describe, expect, it, vi } from "vitest";

const db = vi.hoisted(() => ({
  prorroga: { findUnique: vi.fn(), updateMany: vi.fn() },
}));
vi.mock("@/lib/db", () => ({ prisma: db }));

import { PATCH } from "@/app/api/prorrogas/[id]/anular/route";

const llamar = (id: string) =>
  PATCH(new Request(`http://localhost/api/prorrogas/${id}/anular`, { method: "PATCH" }), {
    params: Promise.resolve({ id }),
  });

const temporal = { id: 22, tipo: "temporal", anuladaEn: null };

beforeEach(() => {
  vi.clearAllMocks();
  db.prorroga.findUnique.mockResolvedValue(temporal);
  db.prorroga.updateMany.mockResolvedValue({ count: 1 });
});

describe("PATCH /api/prorrogas/[id]/anular", () => {
  it("anula una temporal: guarda la fecha de anulación y no borra nada", async () => {
    const res = await llamar("22");

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ data: { id: 22 } });
    const [args] = db.prorroga.updateMany.mock.calls[0];
    expect(args.where).toEqual({ id: 22, anuladaEn: null });
    expect(args.data.anuladaEn).toBeInstanceOf(Date);
    expect(Object.keys(args.data)).toEqual(["anuladaEn"]);
  });

  it("una permanente no se anula (400) y no se toca", async () => {
    db.prorroga.findUnique.mockResolvedValue({ id: 5, tipo: "permanente", anuladaEn: null });

    expect((await llamar("5")).status).toBe(400);
    expect(db.prorroga.updateMany).not.toHaveBeenCalled();
  });

  it("una ya anulada responde 409 y conserva su fecha de anulación", async () => {
    db.prorroga.findUnique.mockResolvedValue({ ...temporal, anuladaEn: new Date() });

    expect((await llamar("22")).status).toBe(409);
    expect(db.prorroga.updateMany).not.toHaveBeenCalled();
  });

  it("si otro pedido la anuló al mismo tiempo (0 filas), responde 409", async () => {
    db.prorroga.updateMany.mockResolvedValue({ count: 0 });

    expect((await llamar("22")).status).toBe(409);
  });

  it("una que no existe responde 404", async () => {
    db.prorroga.findUnique.mockResolvedValue(null);

    expect((await llamar("999")).status).toBe(404);
  });

  it("un id que no es número responde 400 sin consultar la base", async () => {
    expect((await llamar("abc")).status).toBe(400);
    expect(db.prorroga.findUnique).not.toHaveBeenCalled();
  });
});
