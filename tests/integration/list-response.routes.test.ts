import express from "express";
import { randomUUID } from "node:crypto";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { JwtPlugin } from "../../src/config/plugins/jwt.plugin";
import { PostgresDatabase } from "../../src/data/postgres";
import { AppRoutes } from "../../src/presentation/routes/routes";
import { fetchContract } from "../support/contract";

type ListBody = { items: { id: string }[]; total: number };

const db = () => PostgresDatabase.client;
const tag = randomUUID().slice(0, 8);
const userIds: string[] = [];
let profileId = "";
let server: Server;
let api = "";
let headers: Record<string, string> = {};

const user = async (suffix: string) => {
  const created = await db().usuario.create({ data: {
    nombre: "Lista", apellido: suffix, correo: `list-${suffix}-${tag}@example.test`, telefono: `ls${suffix}${tag}`,
    password: "unused", emailValidated: true, rol: "SUPER_ROLE", allowedApps: ["ADMIN_WEB"],
    appPermissions: { create: { app: "ADMIN_WEB", permissionProfileId: profileId } },
  } });
  userIds.push(created.id);
  return created.id;
};

const list = async (path: string) => {
  const res = await fetchContract(`${api}${path}`, { headers });
  return { status: res.status, body: await res.json() as ListBody };
};

beforeAll(async () => {
  await PostgresDatabase.connect({ databaseUrl: process.env.DATABASE_URL!, poolMax: 4 });
  profileId = (await db().permissionProfile.create({ data: { app: "ADMIN_WEB", nombre: `lista-${tag}`, modules: ["users", "permissionProfiles"] } })).id;
  const actorId = await user("actor");
  await user("b");
  await user("c");
  headers = { Authorization: `Bearer ${String(await JwtPlugin.generateToken({ id: actorId, app: "ADMIN_WEB" }))}` };
  const app = express();
  app.use(express.json());
  app.use(AppRoutes.routes);
  server = app.listen(0, "127.0.0.1");
  await new Promise<void>((resolve) => server.once("listening", resolve));
  api = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
});

afterAll(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
  await db().usuario.deleteMany({ where: { id: { in: userIds } } });
  await db().permissionProfile.deleteMany({ where: { id: profileId } });
  await PostgresDatabase.disconnect();
});

describe("GET /api/usuarios", () => {
  it("returns the whole list as { items, total } without page or limit", async () => {
    const { status, body } = await list("/usuarios");
    expect(status).toBe(200);
    expect(body.total).toBe(body.items.length);
    expect(body.items.map((item) => item.id)).toEqual(expect.arrayContaining(userIds));
  });

  it("returns one page with page and limit, and total counts the whole list", async () => {
    const all = await list("/usuarios");
    const first = await list("/usuarios?page=1&limit=2");
    const second = await list("/usuarios?page=2&limit=2");
    expect(first.body.items).toHaveLength(2);
    expect(first.body.total).toBe(all.body.total);
    expect(second.body.items[0]?.id).not.toBe(first.body.items[0]?.id);
  });

  it("returns an empty page past the end", async () => {
    const { status, body } = await list("/usuarios?page=500&limit=100");
    expect(status).toBe(200);
    expect(body.items).toEqual([]);
    expect(body.total).toBeGreaterThanOrEqual(3);
  });

  it("rejects an out-of-range limit like the other paginated lists", async () => {
    const res = await fetchContract(`${api}/usuarios?limit=0`, { headers });
    expect(res.status).toBe(400);
  });
});

describe("GET /api/permission-profiles", () => {
  it("returns the catalog as { items, total }", async () => {
    const { status, body } = await list("/permission-profiles?app=ADMIN_WEB");
    expect(status).toBe(200);
    expect(body.total).toBe(body.items.length);
    expect(body.items.map((item) => item.id)).toContain(profileId);
  });
});
