import { Router } from "express";
import { describe, expect, it } from "vitest";
import { AuthMiddleware } from "../../src/presentation/middlewares/auth.middleware";
import { requireInstallationAuth, requireLinkTokenAuth } from "../../src/presentation/middlewares/sync-auth.middleware";
import { routeInventory } from "../../src/presentation/routes/route-inventory";
import { AppRoutes } from "../../src/presentation/routes/routes";
import { ACCESS } from "../../src/presentation/openapi/common";

const endpoint = () => undefined;

describe("Inventario de rutas", () => {
  it("las fábricas dejan valores inmutables en cada instancia", () => {
    const factories = [
      [AuthMiddleware.requireApps("ADMIN_WEB"), "allowedApps", ["ADMIN_WEB"]],
      [AuthMiddleware.requireRoles("ADMIN_ROLE", "SUPER_ROLE"), "allowedRoles", ["ADMIN_ROLE", "SUPER_ROLE"]],
      [AuthMiddleware.requireModules("users", "projects"), "allowedModules", ["users", "projects"]],
    ] as const;
    for (const [middleware, name, allowed] of factories) {
      const descriptor = Object.getOwnPropertyDescriptor(middleware, name);
      expect(descriptor?.value).toEqual(allowed);
      expect(descriptor?.writable).toBe(false);
      expect(descriptor?.configurable).toBe(false);
      expect(Object.isFrozen(descriptor?.value)).toBe(true);
    }
    expect(AuthMiddleware.requireRoles("ADMIN_ROLE")).not.toBe(AuthMiddleware.requireRoles("ADMIN_ROLE"));
  });

  it("hereda el acceso del montaje sin contaminar rutas hermanas", () => {
    const router = Router();
    const protectedRouter = Router();
    protectedRouter.use(AuthMiddleware.requireRoles("SUPER_ROLE", "ADMIN_ROLE"));
    protectedRouter.use(AuthMiddleware.requireModules("users", "projects"));
    protectedRouter.delete("/:id", AuthMiddleware.requireRoles("SUPER_ROLE"), AuthMiddleware.requireModules("installations"), endpoint);
    router.use("/api/protected", AuthMiddleware.requireAuth, AuthMiddleware.requireApps("ADMIN_WEB"), protectedRouter);
    const publicRouter = Router();
    publicRouter.get("/", endpoint);
    router.use("/api/public", publicRouter);
    const inventory = routeInventory(router);
    expect(inventory.get("DELETE /api/protected/:id")).toEqual({ ...ACCESS.admin, roles: ["SUPER_ROLE"], modules: [["installations"], ["projects", "users"]], level: "full" });
    expect(inventory.get("GET /api/public")).toEqual(ACCESS.public);
  });

  it("distingue los tokens de Sync y respeta el orden de router.use", () => {
    const router = Router();
    router.get("/link", requireLinkTokenAuth, endpoint);
    router.use(requireInstallationAuth);
    router.get("/status", endpoint);
    const inventory = routeInventory(router);
    expect(inventory.get("GET /link")).toEqual(ACCESS.linkToken);
    expect(inventory.get("GET /status")).toEqual(ACCESS.installation);
  });

  it("excluye las herramientas de desarrollo incluso cuando están montadas", () => {
    const router = Router();
    const dev = Router();
    dev.get("/", endpoint);
    router.use("/api/dev/ticket-lab", dev);
    router.use("/api/dev/mail-preview", dev);
    router.get("/api/ping", endpoint);
    expect([...routeInventory(router).keys()]).toEqual(["GET /api/ping"]);
  });

  it("lee las protecciones reales y las rutas públicas de ADMINISTRATIVO", () => {
    const inventory = routeInventory(AppRoutes.routes);
    for (const path of ["/api/ping", "/api/docs", "/api/openapi.json", "/api/health"]) expect(inventory.get(`GET ${path}`)).toEqual(ACCESS.public);
    expect(inventory.get("POST /api/auth/login-correo")).toEqual(ACCESS.public);
    expect(inventory.get("GET /api/auth/renew")).toEqual(ACCESS.session);
    expect(inventory.get("GET /api/usuarios")).toEqual({ ...ACCESS.admin, roles: ["ADMIN_ROLE", "SUPER_ROLE"], modules: [["users"]], level: "view" });
    expect(inventory.get("DELETE /api/usuarios/:id")).toEqual({ ...ACCESS.admin, roles: ["SUPER_ROLE"], modules: [["users"]], level: "full" });
    expect(inventory.get("POST /api/sync/installation-link/preview")).toEqual(ACCESS.linkToken);
    expect(inventory.get("GET /api/sync/status")).toEqual(ACCESS.installation);
    expect(inventory.get("POST /api/stripe/webhook")).toEqual(ACCESS.stripeSignature);
    expect([...inventory.keys()].some((key) => key.includes("/api/dev/"))).toBe(false);
  });
});
