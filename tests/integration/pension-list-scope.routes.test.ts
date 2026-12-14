import express from "express";
import { randomUUID } from "node:crypto";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { JwtPlugin } from "../../src/config/plugins/jwt.plugin";
import { PostgresDatabase } from "../../src/data/postgres";
import { AppRoutes } from "../../src/presentation/routes/routes";
import { fetchContract } from "../support/contract";

type ListBody = { items: { id: string; proyecto: string }[]; total: number };

const db = () => PostgresDatabase.client;
const tag = randomUUID().slice(0, 8);
const userIds: string[] = [];
const projectIds: string[] = [];
const pensionIds: string[] = [];
const tokens: Record<string, string> = {};
let profileId = "";
let server: Server;
let api = "";

const user = async (name: string, rol: "ADMIN_ROLE" | "SUPER_ROLE", parkings: string[]) => {
  const created = await db().usuario.create({ data: {
    nombre: "Alcance", apellido: name, correo: `scope-${name}-${tag}@example.test`, telefono: `sc${name}${tag}`,
    password: "unused", emailValidated: true, rol, allowedApps: ["ADMIN_WEB"],
    appPermissions: { create: { app: "ADMIN_WEB", permissionProfileId: profileId } },
    parkings: { create: parkings.map((proyectoId) => ({ proyectoId })) },
  } });
  userIds.push(created.id);
  tokens[name] = String(await JwtPlugin.generateToken({ id: created.id, app: "ADMIN_WEB" }));
};

const pensionsSeenBy = async (name: string, query = "") => {
  const res = await fetchContract(`${api}/pensiones${query}`, { headers: { Authorization: `Bearer ${tokens[name]}` } });
  const body = await res.json() as ListBody;
  return { status: res.status, body, ids: body.items.map((item) => item.id).sort() };
};

beforeAll(async () => {
  await PostgresDatabase.connect({ databaseUrl: process.env.DATABASE_URL!, poolMax: 4 });
  profileId = (await db().permissionProfile.create({ data: { app: "ADMIN_WEB", nombre: `alcance-${tag}`, modules: ["pensions"] } })).id;
  for (const letter of ["a", "b", "c"]) {
    const projectId = (await db().proyecto.create({ data: { nombre: `Alcance ${letter} ${tag}`, ciudad: "GDL", identificador: `scope-${letter}-${tag}`, coordinates: [0, 0] } })).id;
    projectIds.push(projectId);
    pensionIds.push((await db().pension.create({ data: { proyectoId: projectId, nombre: `Alcance ${letter} ${tag}`, precio: 10 } })).id);
  }
  await user("none", "ADMIN_ROLE", []);
  await user("one", "ADMIN_ROLE", [projectIds[0]]);
  await user("two", "ADMIN_ROLE", [projectIds[0], projectIds[1]]);
  await user("super", "SUPER_ROLE", []);
  const app = express();
  app.use(express.json());
  app.use(AppRoutes.routes);
  server = app.listen(0, "127.0.0.1");
  await new Promise<void>((resolve) => server.once("listening", resolve));
  api = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
});

afterAll(async () => {
  // Super admins left behind would leak into the sync snapshot tests, so clean up even if beforeAll failed halfway.
  if (server) await new Promise<void>((resolve) => server.close(() => resolve()));
  await db().pension.deleteMany({ where: { id: { in: pensionIds } } });
  await db().usuario.deleteMany({ where: { id: { in: userIds } } });
  await db().proyecto.deleteMany({ where: { id: { in: projectIds } } });
  await db().permissionProfile.deleteMany({ where: { id: profileId } });
  await PostgresDatabase.disconnect();
});

describe("GET /api/pensiones only lists the user's projects", () => {
  it("returns nothing to an admin without projects", async () => {
    const { status, body } = await pensionsSeenBy("none");
    expect(status).toBe(200);
    expect(body).toEqual({ items: [], total: 0 });
  });

  it("returns only the pensions of the admin's one project", async () => {
    const { body, ids } = await pensionsSeenBy("one");
    expect(ids).toEqual([pensionIds[0]]);
    expect(body.total).toBe(1);
  });

  it("returns the pensions of every assigned project, and nothing else, to an admin with two", async () => {
    const { body, ids } = await pensionsSeenBy("two");
    expect(ids).toEqual([pensionIds[0], pensionIds[1]].sort());
    expect(body.total).toBe(2);
    expect((await pensionsSeenBy("two", "?page=2&limit=1")).body.total).toBe(2);
  });

  it("does not let the proyecto filter reach a project outside the user's", async () => {
    expect((await pensionsSeenBy("one", `?proyecto=${projectIds[2]}`)).body).toEqual({ items: [], total: 0 });
  });

  it("keeps listing every project for a super admin", async () => {
    const { ids } = await pensionsSeenBy("super");
    expect(ids).toEqual(expect.arrayContaining(pensionIds));
  });
});
