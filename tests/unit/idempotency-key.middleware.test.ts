import type { Request, Response } from "express";
import { describe, expect, it, vi } from "vitest";
import { requireIdempotencyKey } from "../../src/presentation/middlewares/idempotency-key.middleware";

const call = async (value: string | undefined, options?: Parameters<typeof requireIdempotencyKey>[0]) => {
  const json = vi.fn();
  const status = vi.fn().mockReturnValue({ json });
  const req = { header: (name: string) => name === "Idempotency-Key" ? value : undefined } as unknown as Request;
  const res = { status, locals: {} } as unknown as Response;
  const next = vi.fn();
  await requireIdempotencyKey(options)(req, res, next);
  return { status, json, res, next };
};

describe("requireIdempotencyKey", () => {
  it("acepta y recorta una clave válida", async () => {
    const result = await call("  abcdefghij._:-12  ");
    expect(result.next).toHaveBeenCalledOnce();
    expect(result.status).not.toHaveBeenCalled();
    expect(result.res.locals.idempotencyKey).toBe("abcdefghij._:-12");
  });
  it.each([undefined, "", "a".repeat(15), "a".repeat(129), "a".repeat(16) + "/"])("rechaza una clave inválida: %s", async (value) => {
    const result = await call(value);
    expect(result.next).not.toHaveBeenCalled();
    expect(result.status).toHaveBeenCalledWith(400);
    expect(result.json).toHaveBeenCalledWith({ ok: false, message: "Idempotency-Key invalida", error: "Idempotency-Key invalida", code: "BAD_REQUEST", statusCode: 400, details: null });
  });
  it("conserva el código y texto de validación de una ruta móvil", async () => {
    const result = await call(undefined, { message: "Idempotency-Key, projectId y moduleToken son requeridos", code: "VALIDATION_ERROR" });
    expect(result.status).toHaveBeenCalledWith(400);
    expect(result.json).toHaveBeenCalledWith(expect.objectContaining({ message: "Idempotency-Key, projectId y moduleToken son requeridos", code: "VALIDATION_ERROR" }));
  });
  it("acepta el límite máximo de 128 caracteres", async () => {
    const result = await call("a".repeat(128));
    expect(result.next).toHaveBeenCalledOnce();
  });
});
