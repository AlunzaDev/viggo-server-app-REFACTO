import express from "express";
import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { AppRoutes } from "../../src/presentation/routes/routes";
import { errorHandlerMiddleware } from "../../src/presentation/middlewares/error-handler.middleware";
import { AuthPostgresDatasource } from "../../src/infrastructure/datasources/auth/auth.datasource.postgres";
import { UsuarioEntity } from "../../src/domain/entities/auth/usuario.entity";
import { BcryptPasswordHasher } from "../../src/infrastructure/auth/bcrypt-password-hasher";
import { fetchContract, expectContract } from "../support/contract";
import { SessionSchema } from "../../src/presentation/openapi/schemas";

let server: Server;
let base: string;
const post = (path: string, body: object) => fetchContract(`${base}${path}`, {
  method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
});

beforeAll(async () => {
  const app = express();
  app.use(express.json());
  app.use(AppRoutes.routes);
  app.use(errorHandlerMiddleware);
  server = await new Promise<typeof server>((resolve) => {
    const listening = app.listen(0, "127.0.0.1", () => resolve(listening));
  });
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterEach(() => { vi.restoreAllMocks(); });
afterAll(async () => {
  if (server) await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
});

describe("Respuestas HTTP publicadas de la ronda 1", () => {
  it("valida ping y permite seguir leyendo la respuesta", async () => {
    const reply = await fetchContract(`${base}/api/ping`);
    expect(reply.status).toBe(200);
    expect(await reply.json()).toEqual({ service: "viggo-administrativo", status: "ok", message: "pong" });
  });

  it("publica JSON y la página Scalar con integridad", async () => {
    const document = await fetchContract(`${base}/api/openapi.json`);
    expect(document.status).toBe(200);
    expect(await document.json()).toMatchObject({ openapi: "3.1.0", info: { title: "VIGGO ADMINISTRATIVO API" } });
    const docs = await fetchContract(`${base}/api/docs`);
    expect(docs.status).toBe(200);
    expect(await docs.text()).toContain('integrity="sha384-');
  });

  it("valida el error de un DTO y la equivalencia de error y message", async () => {
    const reply = await post("/api/auth/login-correo", {});
    expect(reply.status).toBe(400);
    expect(await reply.json()).toMatchObject({ ok: false, message: "El correo es obligatorio", error: "El correo es obligatorio", code: "VALIDATION_ERROR", statusCode: 400, details: { fields: expect.arrayContaining([{ field: "correo", message: "El correo es obligatorio" }]) } });
  });

  it("valida el 401 real de una ruta protegida", async () => {
    const reply = await fetchContract(`${base}/api/usuarios`);
    expect(reply.status).toBe(401);
    expect(await reply.json()).toMatchObject({ code: "UNAUTHORIZED", message: "Token no proporcionado" });
  });

  it("valida la sesión serializada por el servicio real y excluye la contraseña", async () => {
    const password = "contract-password";
    const user = new UsuarioEntity({ id: "12345678-1234-1234-1234-123456789abc", nombre: "Ana", apellido: "Prueba", correo: "ana@example.com", telefono: "1234567890", password: new BcryptPasswordHasher().hash(password), emailValidated: true, rol: "CLIENT_ROLE", parkings: [], estado: true, google: false, allowedApps: ["OPERATIVE_MOBILE"], appPermissions: [] });
    vi.spyOn(AuthPostgresDatasource.prototype, "findByCorreo").mockResolvedValue(user);
    const reply = await post("/api/auth/login-correo", { correo: user.correo, password, app: "OPERATIVE_MOBILE" });
    expect(reply.status).toBe(200);
    const body = await expectContract(reply, "POST", "/api/auth/login-correo", SessionSchema);
    expect(body.usuario.id).toBe(user.id);
    expect(body.usuario).not.toHaveProperty("password");
    expect(body.usuario.modules).toEqual([]);
    expect(body.token).not.toBe("");
  });

  it("documenta el HTML de recuperación expirada sin convertirlo en ApiError", async () => {
    vi.spyOn(AuthPostgresDatasource.prototype, "getUserByPasswordResetToken").mockResolvedValue(null);
    const reply = await fetchContract(`${base}/api/auth/reset-password/expired`);
    expect(reply.status).toBe(400);
    expect(reply.headers.get("content-type")).toContain("text/html");
  });

  it("documenta un diagnóstico de base de datos sin conexión", async () => {
    const reply = await fetchContract(`${base}/api/health/db`);
    expect(reply.status).toBe(503);
    expect(await reply.json()).toMatchObject({ service: "viggo-administrativo", status: "down", latencyMs: null });
  });
});
