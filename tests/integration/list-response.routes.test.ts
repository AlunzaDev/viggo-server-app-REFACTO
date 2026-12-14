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
let actorId = "";
let projectId = "";
let emptyProjectId = "";
let pensionId = "";
let emptyPensionId = "";
let server: Server;
let api = "";
let headers: Record<string, string> = {};
let mobileHeaders: Record<string, string> = {};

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
  profileId = (await db().permissionProfile.create({ data: { app: "ADMIN_WEB", nombre: `lista-${tag}`, modules: ["users", "permissionProfiles", "pensions", "pensionPasses", "modules", "projects", "installations"] } })).id;
  actorId = await user("actor");
  await user("b");
  await user("c");
  await user("d");
  projectId = (await db().proyecto.create({ data: { nombre: `Lista ${tag}`, ciudad: "GDL", identificador: `list-${tag}`, coordinates: [0, 0] } })).id;
  emptyProjectId = (await db().proyecto.create({ data: { nombre: `Lista vacia ${tag}`, ciudad: "GDL", identificador: `list-empty-${tag}`, coordinates: [0, 0] } })).id;
  pensionId = (await db().pension.create({ data: { proyectoId: projectId, nombre: `Lista ${tag}`, precio: 10 } })).id;
  emptyPensionId = (await db().pension.create({ data: { proyectoId: projectId, nombre: `Lista sin pases ${tag}`, precio: 20 } })).id;
  for (const [index, usuarioId] of userIds.slice(0, 3).entries()) {
    await db().pensionPass.create({ data: { pensionId, usuarioId, name: `${tag}-${index}`, idPass: `list-${tag}-${index}` } });
  }
  headers = { Authorization: `Bearer ${String(await JwtPlugin.generateToken({ id: actorId, app: "ADMIN_WEB" }))}` };
  const mobileUser = await db().usuario.create({ data: {
    nombre: "Lista", apellido: "movil", correo: `list-mobile-${tag}@example.test`, telefono: `lsm${tag}`,
    password: "unused", emailValidated: true, rol: "CLIENT_ROLE", allowedApps: ["OPERATIVE_MOBILE"],
    parkings: { create: [{ proyectoId: projectId }, { proyectoId: emptyProjectId }] },
  } });
  userIds.push(mobileUser.id);
  await db().pensionPass.create({ data: { pensionId, usuarioId: mobileUser.id, name: `${tag}-mobile`, idPass: `list-${tag}-mobile` } });
  mobileHeaders = { Authorization: `Bearer ${String(await JwtPlugin.generateToken({ id: mobileUser.id, app: "OPERATIVE_MOBILE" }))}` };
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
  await db().pensionPass.deleteMany({ where: { pensionId: { in: [pensionId, emptyPensionId] } } });
  await db().pension.deleteMany({ where: { proyectoId: projectId } });
  await db().proyecto.deleteMany({ where: { id: { in: [projectId, emptyProjectId] } } });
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
    expect(body.total).toBeGreaterThanOrEqual(4);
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

describe("pension lists", () => {
  it("GET /api/pensiones returns the whole list or one page as { items, total }", async () => {
    const all = await list(`/pensiones?proyecto=${projectId}`);
    expect(all.status).toBe(200);
    expect(all.body.total).toBe(2);
    expect(all.body.items).toHaveLength(2);
    const page = await list(`/pensiones?proyecto=${projectId}&page=2&limit=1`);
    expect(page.body.items).toHaveLength(1);
    expect(page.body.total).toBe(2);
  });

  it("GET /api/pensiones/proyecto/:id lists, is empty for a project without pensions and 404s for a missing project", async () => {
    expect((await list(`/pensiones/proyecto/${projectId}`)).body.total).toBe(2);
    expect((await list(`/pensiones/proyecto/${emptyProjectId}`)).body).toEqual({ items: [], total: 0 });
    expect((await fetchContract(`${api}/pensiones/proyecto/${randomUUID()}`, { headers })).status).toBe(404);
  });

  it("GET /api/pension-pass/pension/:id lists, is empty without passes and 404s for a missing pension", async () => {
    const page = await list(`/pension-pass/pension/${pensionId}?page=1&limit=2`);
    expect(page.body.items).toHaveLength(2);
    expect(page.body.total).toBe(4);
    expect((await list(`/pension-pass/pension/${emptyPensionId}`)).body).toEqual({ items: [], total: 0 });
    expect((await fetchContract(`${api}/pension-pass/pension/${randomUUID()}`, { headers })).status).toBe(404);
  });

  it("GET /api/pension-pass/usuario/:id lists, is empty for a user without passes and 404s for a missing user", async () => {
    expect((await list(`/pension-pass/usuario/${actorId}`)).body.total).toBe(1);
    expect((await list(`/pension-pass/usuario/${userIds[3]}`)).body).toEqual({ items: [], total: 0 });
    expect((await fetchContract(`${api}/pension-pass/usuario/${randomUUID()}`, { headers })).status).toBe(404);
  });

  it("GET /api/pension-pass and /api/pension-pass/me return { items, total }", async () => {
    const all = await list("/pension-pass");
    expect(all.body.total).toBe(all.body.items.length);
    expect(all.body.items.length).toBeGreaterThanOrEqual(3);
    const mine = await list("/pension-pass/me");
    expect(mine.body.total).toBe(1);
  });
});

describe("module, project and installation lists", () => {
  it("GET /api/proyectos returns the whole list or one page as { items, total }", async () => {
    const all = await list("/proyectos");
    expect(all.status).toBe(200);
    expect(all.body.total).toBe(all.body.items.length);
    expect(all.body.items.map((item) => item.id)).toEqual(expect.arrayContaining([projectId, emptyProjectId]));
    const page = await list("/proyectos?page=1&limit=1");
    expect(page.body.items).toHaveLength(1);
    expect(page.body.total).toBe(all.body.total);
  });

  it("GET /api/modulos/proyecto/:id is empty for a project without modules and 404s for a missing project", async () => {
    expect((await list(`/modulos/proyecto/${emptyProjectId}`)).body).toEqual({ items: [], total: 0 });
    expect((await list(`/modulos?proyecto=${emptyProjectId}`)).body).toEqual({ items: [], total: 0 });
    expect((await fetchContract(`${api}/modulos/proyecto/${randomUUID()}`, { headers })).status).toBe(404);
  });

  it("GET /api/modulos/:id/submodulos 404s for a missing module", async () => {
    expect((await fetchContract(`${api}/modulos/${randomUUID()}/submodulos`, { headers })).status).toBe(404);
  });

  it("GET /api/installations returns { items, total }", async () => {
    const all = await list("/installations");
    expect(all.status).toBe(200);
    expect(all.body.total).toBe(all.body.items.length);
  });
});

describe("monitoring lists", () => {
  it("GET /api/operational-incidents returns { items, total }, empty for a project without incidents", async () => {
    const { status, body } = await list(`/operational-incidents?projectId=${emptyProjectId}`);
    expect(status).toBe(200);
    expect(body).toEqual({ items: [], total: 0 });
  });

  it("GET /api/mobile-operations returns { items, total }, empty for a project without operations", async () => {
    const { status, body } = await list(`/mobile-operations?proyectoId=${emptyProjectId}&status=pending`);
    expect(status).toBe(200);
    expect(body).toEqual({ items: [], total: 0 });
  });
});

describe("mobile lists", () => {
  const mobileList = async (path: string) => {
    const res = await fetchContract(`${api}/mobile${path}`, { headers: mobileHeaders });
    return { status: res.status, body: await res.json() as ListBody };
  };

  it("GET /api/mobile/proyectos returns the active projects as { items, total }", async () => {
    const { status, body } = await mobileList("/proyectos");
    expect(status).toBe(200);
    expect(Object.keys(body).sort()).toEqual(["items", "total"]);
    expect(body.total).toBe(body.items.length);
    expect(body.items.map((item) => item.id)).toEqual(expect.arrayContaining([projectId]));
  });

  it("GET /api/mobile/pensiones/proyecto/:id returns { items, total }, empty for a project without pensions", async () => {
    expect((await mobileList(`/pensiones/proyecto/${projectId}`)).body.total).toBe(2);
    expect((await mobileList(`/pensiones/proyecto/${emptyProjectId}`)).body).toEqual({ items: [], total: 0 });
  });

  it("GET /api/mobile/pension-pass/me returns the user's passes as { items, total }", async () => {
    const { status, body } = await mobileList("/pension-pass/me");
    expect(status).toBe(200);
    expect(body.total).toBe(1);
    expect(body.items).toHaveLength(1);
  });
});
