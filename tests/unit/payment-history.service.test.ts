import { describe, expect, it, vi } from "vitest";
import { PaymentHistoryService } from "../../src/application/services/payments/payment-history.service";
import type { PaymentRepository } from "../../src/domain/repositories/payments/payment.repository";

const repository = (payments: unknown[], total: number) => ({
  countByUser: vi.fn().mockResolvedValue(total),
  getByUser: vi.fn().mockResolvedValue(payments),
  countAll: vi.fn().mockResolvedValue(total),
  getAll: vi.fn().mockResolvedValue(payments),
}) as unknown as PaymentRepository & { countByUser: ReturnType<typeof vi.fn>; getByUser: ReturnType<typeof vi.fn> };

describe("PaymentHistoryService.getHistory", () => {
  it("responde { items, total } con la página pedida y el total del filtro", async () => {
    const repo = repository([{ id: "p1" }], 41);
    const result = await new PaymentHistoryService(repo).getHistory("u1", { page: "2", limit: "20", status: "succeeded" });
    expect(result).toEqual({ items: [{ id: "p1" }], total: 41 });
    expect(repo.getByUser).toHaveBeenCalledWith("u1", expect.objectContaining({ page: 2, limit: 20, status: "succeeded" }));
    expect(repo.countByUser).toHaveBeenCalledWith("u1", expect.objectContaining({ status: "succeeded" }));
  });

  it("sin pagos responde una lista vacía", async () => {
    await expect(new PaymentHistoryService(repository([], 0)).getHistory("u1", {})).resolves.toEqual({ items: [], total: 0 });
  });

  it("rechaza un estado desconocido", async () => {
    await expect(new PaymentHistoryService(repository([], 0)).getHistory("u1", { status: "lost" })).rejects.toMatchObject({ statusCode: 400 });
  });
});


describe("PaymentHistoryService.listAll", () => {
  it("pasa el alcance sin restricción para SUPER_ROLE", async () => {
    const repo = repository([{ id: "p1" }], 1);
    const access = { all: true, allowed: [] };
    await new PaymentHistoryService(repo).listAll({}, access);
    expect(repo.getAll).toHaveBeenCalledWith(expect.objectContaining({ page: 1, limit: 20 }), access);
    expect(repo.countAll).toHaveBeenCalledWith(expect.any(Object), access);
  });

  it("pasa los proyectos permitidos para ADMIN_ROLE", async () => {
    const repo = repository([{ id: "p1" }], 1);
    const access = { all: false, allowed: ["project-1", "project-2"] };
    await new PaymentHistoryService(repo).listAll({}, access);
    expect(repo.getAll).toHaveBeenCalledWith(expect.any(Object), access);
    expect(repo.countAll).toHaveBeenCalledWith(expect.any(Object), access);
  });
});
