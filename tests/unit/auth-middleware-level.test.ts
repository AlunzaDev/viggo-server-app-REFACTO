import { describe, expect, it, vi } from "vitest";
import { AuthMiddleware } from "../../src/presentation/middlewares/auth.middleware";
import type { Response } from "express";

const request = (method: string, modules: string[], moduleLevels: Record<string, string>, rol = "ADMIN_ROLE") => ({
  method,
  usuario: { modules, moduleLevels, rol },
}) as never;

type TestResponse = Response & { statusCode?: number; body?: { message?: string } };
const response = (): TestResponse => {
  const result = {} as TestResponse;
  result.json = vi.fn((body: { message?: string }) => { result.body = body; return result; });
  result.status = vi.fn((statusCode: number) => { result.statusCode = statusCode; return result; });
  return result;
};

describe("AuthMiddleware niveles de módulo", () => {
  it("rechaza nivel insuficiente con el mensaje de perfil", () => {
    const middleware = AuthMiddleware.requireModules("projects");
    const next = vi.fn();
    const res = response();
    middleware(request("POST", ["projects"], { projects: "view" }), res, next);
    expect(next).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(403);
    expect(res.body?.message).toBe("Tu perfil no permite esta acción");
  });

  it("rechaza cuando no tiene el módulo", () => {
    const res = response();
    AuthMiddleware.requireModules("projects")(request("GET", [], {}), res, vi.fn());
    expect(res.body?.message).toBe("Acceso denegado");
  });

  it("permite un nivel mayor y omite la comprobación para SUPER_ROLE", () => {
    const middleware = AuthMiddleware.requireModules("projects");
    const next = vi.fn();
    middleware(request("POST", ["projects"], { projects: "full" }), response(), next);
    expect(next).toHaveBeenCalledOnce();
    const superNext = vi.fn();
    middleware(request("DELETE", [], {}, "SUPER_ROLE"), response(), superNext);
    expect(superNext).toHaveBeenCalledOnce();
  });

  it("aplica un nivel explícito independientemente del método", () => {
    const full = AuthMiddleware.requireModuleLevel("full", "projects");
    const rejected = response();
    full(request("PATCH", ["projects"], { projects: "edit" }), rejected, vi.fn());
    expect(rejected.body?.message).toBe("Tu perfil no permite esta acción");

    const view = AuthMiddleware.requireModuleLevel("view", "projects");
    const next = vi.fn();
    view(request("DELETE", ["projects"], { projects: "view" }), response(), next);
    expect(next).toHaveBeenCalledOnce();
  });
});
