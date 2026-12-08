import express from "express";
import { randomUUID } from "node:crypto";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { JwtPlugin } from "../../src/config/plugins/jwt.plugin";
import { PostgresDatabase } from "../../src/data/postgres";
import { AppRoutes } from "../../src/presentation/routes/routes";
import { fetchContract } from "../support/contract";

const db = () => PostgresDatabase.client;
const tag = randomUUID().slice(0, 8);
const profileIds: string[] = [];
const userIds: string[] = [];
let server: Server;
let base = "";
let headers: Record<string, string> = {};
let ownProfileId = "";
let otherProfileId = "";

const profile = async (nombre: string) => {
  const created = await db().permissionProfile.create({ data: { app: "ADMIN_WEB", nombre: `${nombre}-${tag}`, modules: ["projects", "permissionProfiles"] } });
  profileIds.push(created.id);
  return created.id;
};

const admin = async (permissionProfileId: string, suffix: string) => {
  const created = await db().usuario.create({ data: {
    nombre: "Perfil", apellido: suffix, correo: `profile-${suffix}-${tag}@example.test`, telefono: `pp${suffix}${tag}`,
    password: "unused", emailValidated: true, rol: "SUPER_ROLE", allowedApps: ["ADMIN_WEB"],
    appPermissions: { create: { app: "ADMIN_WEB", permissionProfileId } },
  } });
  userIds.push(created.id);
  return created.id;
};

const patch = (id: string, body: Record<string, unknown>) =>
  fetchContract(`${base}/${id}`, { method: "PATCH", headers, body: JSON.stringify(body) });

beforeAll(async () => {
  await PostgresDatabase.connect({ databaseUrl: process.env.DATABASE_URL!, poolMax: 4 });
  ownProfileId = await profile("own");
  otherProfileId = await profile("other");
  const actorId = await admin(ownProfileId, "actor");
  await admin(otherProfileId, "other");
  const token = String(await JwtPlugin.generateToken({ id: actorId, app: "ADMIN_WEB" }));
  headers = { Authorization: `Bearer ${token}`, "Content-Type": "application/json" };
  const app = express();
  app.use(express.json());
  app.use(AppRoutes.routes);
  server = app.listen(0, "127.0.0.1");
  await new Promise<void>((resolve) => server.once("listening", resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/permission-profiles`;
});

afterAll(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
  await db().usuario.deleteMany({ where: { id: { in: userIds } } });
  await db().permissionProfile.deleteMany({ where: { id: { in: profileIds } } });
  await PostgresDatabase.disconnect();
});

describe("permission profile deactivation", () => {
  it("does not let an administrator deactivate the profile they use", async () => {
    const rejected = await patch(ownProfileId, { estado: false });
    expect(rejected.status).toBe(409);
    expect(await rejected.json()).toMatchObject({ code: "OWN_PROFILE_DEACTIVATION", message: "No puedes desactivar el perfil con el que entras" });
    expect((await db().permissionProfile.findUniqueOrThrow({ where: { id: ownProfileId } })).estado).toBe(true);

    const listed = await fetchContract(base, { headers });
    expect(listed.status).toBe(200);
  });

  it("still edits the own profile without changing its state", async () => {
    const edited = await patch(ownProfileId, { descripcion: "Perfil del administrador" });
    expect(edited.status).toBe(200);
    expect(await edited.json()).toMatchObject({ profile: { id: ownProfileId, descripcion: "Perfil del administrador", estado: true } });
  });

  it("deactivates the profile of another user", async () => {
    const deactivated = await patch(otherProfileId, { estado: false });
    expect(deactivated.status).toBe(200);
    expect(await deactivated.json()).toMatchObject({ profile: { id: otherProfileId, estado: false } });
  });
});
