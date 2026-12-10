import express from "express";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PostgresDatabase } from "../../src/data/postgres";
import { JwtPlugin } from "../../src/config/plugins/jwt.plugin";
import { AuthPostgresDatasource } from "../../src/infrastructure/datasources/auth/auth.datasource.postgres";
import { UserPostgresDatasource } from "../../src/infrastructure/datasources/auth/user.datasource.postgres";
import { AuthMiddleware } from "../../src/presentation/middlewares/auth.middleware";

const tag = `t-sv-${Date.now().toString(36)}`;
const db = () => PostgresDatabase.client;
const auth = new AuthPostgresDatasource();
const usuarios = new UserPostgresDatasource();

let server: Server;
let baseUrl = "";
let userId = "";

const tokenFor = async (sv?: number) =>
  String(await JwtPlugin.generateToken(sv === undefined ? { id: userId, app: "OPERATIVE_MOBILE" } : { id: userId, app: "OPERATIVE_MOBILE", sv }));

const me = async (token: string) => fetch(`${baseUrl}/me`, { headers: { Authorization: `Bearer ${token}` } });
const storedVersion = async () => (await db().usuario.findUniqueOrThrow({ where: { id: userId } })).sessionVersion;

beforeAll(async () => {
  await PostgresDatabase.connect({ databaseUrl: process.env.DATABASE_URL!, poolMax: 2 });
  userId = (await db().usuario.create({ data: { nombre: "Sesion", apellido: "Prueba", password: "hash",
    correo: `${tag}@example.com`, telefono: tag, emailValidated: true, allowedApps: ["OPERATIVE_MOBILE"] } })).id;
  const app = express();
  app.get("/me", AuthMiddleware.requireAuth, (_req, res) => res.json({ ok: true }));
  server = app.listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

afterAll(async () => {
  await new Promise((resolve) => server.close(resolve));
  await db().usuario.deleteMany({ where: { telefono: { startsWith: tag } } });
  await PostgresDatabase.disconnect();
});

describe("session version", () => {
  it("accepts tokens issued before the version existed while the password has not changed", async () => {
    expect(await storedVersion()).toBe(0);
    expect((await me(await tokenFor())).status).toBe(200);
    expect((await me(await tokenFor(0))).status).toBe(200);
  });

  it("revokes older tokens when the user changes the password", async () => {
    const before = await tokenFor();
    await auth.updatePassword(userId, "new-hash");
    expect(await storedVersion()).toBe(1);
    const revoked = await me(before);
    expect(revoked.status).toBe(401);
    expect(await revoked.json()).toMatchObject({ ok: false, statusCode: 401, code: "UNAUTHORIZED" });
    expect((await me(await tokenFor(1))).status).toBe(200);
  });

  it("revokes them on a password reset and on an admin password edit, but not on other edits", async () => {
    await auth.resetPassword(userId, "reset-hash");
    expect(await storedVersion()).toBe(2);
    expect((await me(await tokenFor(1))).status).toBe(401);

    await usuarios.update(userId, { password: "admin-hash" });
    expect(await storedVersion()).toBe(3);

    await usuarios.update(userId, { nombre: "Otro nombre" });
    expect(await storedVersion()).toBe(3);
    expect((await me(await tokenFor(3))).status).toBe(200);
  });
});
