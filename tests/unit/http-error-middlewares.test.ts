import express from "express";
import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { JwtPlugin } from "../../src/config/plugins/jwt.plugin";
import { AuthMiddleware } from "../../src/presentation/middlewares/auth.middleware";
import { requireInstallationAuth, requireLinkTokenAuth, SYNC_TOKEN_ROTATION_HEADER } from "../../src/presentation/middlewares/sync-auth.middleware";
import { rateLimitMiddleware } from "../../src/presentation/middlewares/rate-limit.middleware";
import { uploadProjectImage } from "../../src/presentation/middlewares/project-image-upload.middleware";
import { uploadUserImage } from "../../src/presentation/middlewares/user-image-upload.middleware";
import { uploadProviderLogo } from "../../src/presentation/middlewares/provider-logo-upload.middleware";

const repositories = vi.hoisted(() => ({
  findUser: vi.fn(),
  findProfile: vi.fn(),
  authenticateInstallation: vi.fn(),
  findProject: vi.fn(),
}));

vi.mock("../../src/presentation/dependencies/repositories.dependencies", () => ({
  buildAuthRepository: () => ({ findById: repositories.findUser }),
  buildPermissionProfileRepository: () => ({ findById: repositories.findProfile }),
  buildInstallationsRepository: () => ({ authenticateSyncToken: repositories.authenticateInstallation }),
  buildSyncRepository: () => ({ findProjectByLinkToken: repositories.findProject }),
}));

vi.mock("multer", async () => {
  const actual = await vi.importActual<{ default: typeof import("multer") }>("multer");
  const multer = actual.default;
  return {
    ...actual,
    MulterError: multer.MulterError,
    default: Object.assign(
      (options?: Parameters<typeof multer>[0]) => multer(options),
      multer,
      { diskStorage: () => multer.memoryStorage() },
    ),
  };
});

const app = express();
const ok: express.RequestHandler = (_req, res) => { res.json({ ok: true }); };
app.get("/auth", AuthMiddleware.requireAuth, ok);
app.get("/roles", AuthMiddleware.requireRoles("SUPER_ROLE"), ok);
app.get("/admin", AuthMiddleware.requireAuth, AuthMiddleware.requireRoles("SUPER_ROLE"), ok);
app.get("/installation", requireInstallationAuth, ok);
app.get("/link", requireLinkTokenAuth, ok);
app.get("/limited", rateLimitMiddleware({ windowMs: 60_000, maxRequests: 1 }), ok);
app.post("/project-image", uploadProjectImage, ok);
app.post("/user-image", uploadUserImage, ok);
app.post("/provider-logo", uploadProviderLogo, ok);

let server: Server;
let baseUrl: string;
beforeAll(async () => {
  server = await new Promise<Server>((resolve) => {
    const listening = app.listen(0, "127.0.0.1", () => resolve(listening));
  });
  baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(async () => {
  if (server) await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
});
beforeEach(() => {
  for (const mock of Object.values(repositories)) mock.mockReset().mockResolvedValue(null);
  vi.restoreAllMocks();
});

const get = (path: string, headers: Record<string, string> = {}) => fetch(baseUrl + path, { headers });
const tokenFor = async (payload: object, duration?: number): Promise<string> => {
  const token = await JwtPlugin.generateToken(payload, duration);
  if (typeof token !== "string") throw new Error("No se pudo generar el token de prueba");
  return token;
};
const authorization = (token: string) => ({ Authorization: `Bearer ${token}` });
const assertError = async (response: Response, status: number, message: string, code: string, details: object | null = null) => {
  expect(response.status).toBe(status);
  expect(response.headers.get("content-type")).toContain("application/json");
  expect(await response.json()).toEqual({ ok: false, message, error: message, statusCode: status, code, details });
};

describe("Errores HTTP de autenticación", () => {
  it("responde 401 en español sin token", async () => {
    await assertError(await get("/auth"), 401, "Token no proporcionado", "UNAUTHORIZED");
    expect(repositories.findUser).not.toHaveBeenCalled();
  });

  it("responde 401 UNAUTHORIZED con un token inválido", async () => {
    await assertError(await get("/auth", authorization("incorrecto")), 401, "Sesión inválida", "UNAUTHORIZED");
  });

  it("conserva UNAUTHORIZED cuando JwtPlugin devuelve null por expiración", async () => {
    const token = await tokenFor({ id: "usuario", app: "ADMIN_WEB" }, -60);
    await assertError(await get("/auth", authorization(token)), 401, "Sesión inválida", "UNAUTHORIZED");
  });

  it("conserva TOKEN_EXPIRED si la excepción llega identificada", async () => {
    vi.spyOn(JwtPlugin, "validateToken").mockRejectedValueOnce(Object.assign(new Error("jwt expired"), { name: "TokenExpiredError" }));
    await assertError(await get("/auth", authorization("token")), 401, "El token ha expirado", "TOKEN_EXPIRED");
  });

  it("rechaza un payload inválido", async () => {
    const token = await tokenFor({ id: "usuario" });
    await assertError(await get("/auth", authorization(token)), 401, "Sesión inválida", "UNAUTHORIZED");
  });

  it("responde 401 cuando no existe el usuario", async () => {
    const token = await tokenFor({ id: "usuario", app: "ADMIN_WEB" });
    await assertError(await get("/auth", authorization(token)), 401, "Usuario no encontrado", "UNAUTHORIZED");
  });

  it("responde 403 cuando el rol no permite la operación", async () => {
    repositories.findUser.mockResolvedValueOnce({ id: "usuario", estado: true, emailValidated: true, rol: "ADMIN_ROLE", allowedApps: ["ADMIN_WEB"], parkings: [], appPermissions: [{ app: "ADMIN_WEB", permissionProfileId: "perfil" }] });
    repositories.findProfile.mockResolvedValueOnce({ id: "perfil", estado: true, app: "ADMIN_WEB", modules: [] });
    const token = await tokenFor({ id: "usuario", app: "ADMIN_WEB" });
    await assertError(await get("/admin", authorization(token)), 403, "Acceso denegado", "FORBIDDEN");
  });

  it("responde 401 si se exige un rol sin autenticación", async () => {
    await assertError(await get("/roles"), 401, "No autorizado", "UNAUTHORIZED");
  });
});

describe("Errores HTTP de sincronización", () => {
  it("rechaza una instalación sin token", async () => {
    await assertError(await get("/installation"), 401, "Token de instalación inválido", "UNAUTHORIZED");
  });

  it("conserva el 400 por identificador de instalación ausente", async () => {
    await assertError(await get("/installation", authorization("token")), 400, "X-Viggo-Installation-Id es requerido", "BAD_REQUEST");
  });

  it("rechaza un token de instalación no reconocido", async () => {
    await assertError(await get("/installation", { ...authorization("token"), "X-Viggo-Installation-Id": "inst" }), 401, "Token de instalación inválido", "UNAUTHORIZED");
  });

  it("conserva el encabezado de rotación y la respuesta exitosa", async () => {
    repositories.authenticateInstallation.mockResolvedValueOnce({ installationId: "inst", proyectoId: "proyecto", rotationRequested: true });
    const response = await get("/installation", { ...authorization("token"), "X-Viggo-Installation-Id": "inst" });
    expect(response.status).toBe(200);
    expect(response.headers.get(SYNC_TOKEN_ROTATION_HEADER)).toBe("required");
    expect(await response.json()).toEqual({ ok: true });
  });

  it("rechaza un token de vinculación no reconocido", async () => {
    await assertError(await get("/link", { ...authorization("token"), "X-Viggo-Installation-Id": "inst" }), 401, "Token de vinculacion invalido", "UNAUTHORIZED");
  });
});

describe("Límite de solicitudes y subidas", () => {
  it("conserva Retry-After en el 429 uniforme", async () => {
    expect((await get("/limited")).status).toBe(200);
    const blocked = await get("/limited");
    expect(Number(blocked.headers.get("retry-after"))).toBeGreaterThan(0);
    await assertError(blocked, 429, "Demasiados intentos. Intenta de nuevo más tarde.", "TOO_MANY_REQUESTS");
  });

  it.each(["/project-image", "/user-image"])("conserva el 400 por tipo de archivo inválido en %s", async (path) => {
    const form = new FormData();
    form.append("image", new Blob(["texto"], { type: "text/plain" }), "archivo.txt");
    await assertError(await fetch(baseUrl + path, { method: "POST", body: form }), 400, "Solo se permiten archivos de imagen", "BAD_REQUEST");
  });

  it.each(["/project-image", "/user-image"])("traduce un campo inesperado en %s sin cambiar el 400", async (path) => {
    const form = new FormData();
    form.append("otro", new Blob(["texto"]), "archivo.txt");
    await assertError(await fetch(baseUrl + path, { method: "POST", body: form }), 400, "Campo de archivo no esperado", "BAD_REQUEST", { code: "LIMIT_UNEXPECTED_FILE" });
  });

  it.each([
    ["/project-image", "image", "La imagen debe pesar menos de 1.5 MB"],
    ["/user-image", "image", "La imagen debe pesar menos de 1.5 MB"],
    ["/provider-logo", "logo", "Logo inválido o mayor a 1.5 MB"],
  ])("conserva el 400 por tamaño excedido en %s", async (path, field, message) => {
    const form = new FormData();
    form.append(field, new Blob([new Uint8Array(1_500_001)], { type: "image/png" }), "archivo.png");
    await assertError(await fetch(baseUrl + path, { method: "POST", body: form }), 400, message, "BAD_REQUEST");
  });

  it("conserva el mensaje y el 400 del logo inválido", async () => {
    const form = new FormData();
    form.append("otro", new Blob(["texto"]), "archivo.txt");
    await assertError(await fetch(baseUrl + "/provider-logo", { method: "POST", body: form }), 400, "Logo inválido o mayor a 1.5 MB", "BAD_REQUEST");
  });
});
