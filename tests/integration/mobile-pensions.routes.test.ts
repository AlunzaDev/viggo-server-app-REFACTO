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
const projectIds: string[] = [];
let profileId = "";
let activeProjectId = "";
let inactiveProjectId = "";
let activePensionId = "";
let inactivePensionId = "";
let pensionOfInactiveProjectId = "";
let clientHeaders: Record<string, string> = {};
let clientId = "";
let adminHeaders: Record<string, string> = {};
let server: Server;
let api = "";

const project = async (name: string, estado: boolean) => {
  const id = (await db().proyecto.create({ data: { nombre: `App ${name} ${tag}`, ciudad: "GDL", identificador: `app-${name}-${tag}`, coordinates: [0, 0], estado } })).id;
  projectIds.push(id);
  return id;
};
const pension = async (proyectoId: string, name: string, estado: boolean) =>
  (await db().pension.create({ data: { proyectoId, nombre: `App ${name} ${tag}`, precio: 10, estado } })).id;
const get = (path: string, headers: Record<string, string>) => fetchContract(`${api}${path}`, { headers });

beforeAll(async () => {
  await PostgresDatabase.connect({ databaseUrl: process.env.DATABASE_URL!, poolMax: 4 });
  activeProjectId = await project("activo", true);
  inactiveProjectId = await project("inactivo", false);
  activePensionId = await pension(activeProjectId, "activa", true);
  inactivePensionId = await pension(activeProjectId, "inactiva", false);
  pensionOfInactiveProjectId = await pension(inactiveProjectId, "de-inactivo", true);

  const client = await db().usuario.create({ data: {
    nombre: "App", apellido: "cliente", correo: `app-client-${tag}@example.test`, telefono: `apc${tag}`,
    password: "unused", emailValidated: true, rol: "CLIENT_ROLE", allowedApps: ["OPERATIVE_MOBILE"],
  } });
  userIds.push(client.id);
  clientId = client.id;
  await db().pensionPass.create({ data: { pensionId: activePensionId, name: "Libre", idPass: `app-free-${tag}`, estado: true } });
  clientHeaders = { Authorization: `Bearer ${String(await JwtPlugin.generateToken({ id: client.id, app: "OPERATIVE_MOBILE" }))}` };

  profileId = (await db().permissionProfile.create({ data: { app: "ADMIN_WEB", nombre: `app-admin-${tag}`, modules: ["pensions"] } })).id;
  const admin = await db().usuario.create({ data: {
    nombre: "App", apellido: "admin", correo: `app-admin-${tag}@example.test`, telefono: `apa${tag}`,
    password: "unused", emailValidated: true, rol: "ADMIN_ROLE", allowedApps: ["ADMIN_WEB"],
    appPermissions: { create: { app: "ADMIN_WEB", permissionProfileId: profileId } },
  } });
  userIds.push(admin.id);
  adminHeaders = { Authorization: `Bearer ${String(await JwtPlugin.generateToken({ id: admin.id, app: "ADMIN_WEB" }))}` };

  const app = express();
  app.use(express.json());
  app.use(AppRoutes.routes);
  server = app.listen(0, "127.0.0.1");
  await new Promise<void>((resolve) => server.once("listening", resolve));
  api = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
});

afterAll(async () => {
  if (server) await new Promise<void>((resolve) => server.close(() => resolve()));
  await db().pensionPass.deleteMany({ where: { pension: { proyectoId: { in: projectIds } } } });
  await db().pension.deleteMany({ where: { proyectoId: { in: projectIds } } });
  await db().usuario.deleteMany({ where: { id: { in: userIds } } });
  await db().proyecto.deleteMany({ where: { id: { in: projectIds } } });
  await db().permissionProfile.deleteMany({ where: { id: profileId } });
  await PostgresDatabase.disconnect();
});

describe("pensions offered by the app to a client without assigned projects", () => {
  it("lists only the active pensions of an active project", async () => {
    const res = await get(`/mobile/pensiones/proyecto/${activeProjectId}`, clientHeaders);
    expect(res.status).toBe(200);
    const body = await res.json() as ListBody;
    expect(body.items.map((item) => item.id)).toEqual([activePensionId]);
    expect(body.total).toBe(1);
  });

  it("answers 404 for a missing or inactive project", async () => {
    expect((await get(`/mobile/pensiones/proyecto/${randomUUID()}`, clientHeaders)).status).toBe(404);
    expect((await get(`/mobile/pensiones/proyecto/${inactiveProjectId}`, clientHeaders)).status).toBe(404);
  });

  it("shows an active pension of an active project, and 404s for inactive or missing ones", async () => {
    const res = await get(`/mobile/pensiones/${activePensionId}`, clientHeaders);
    expect(res.status).toBe(200);
    expect(((await res.json()) as { pension: { id: string } }).pension.id).toBe(activePensionId);
    expect((await get(`/mobile/pensiones/${inactivePensionId}`, clientHeaders)).status).toBe(404);
    expect((await get(`/mobile/pensiones/${pensionOfInactiveProjectId}`, clientHeaders)).status).toBe(404);
    expect((await get(`/mobile/pensiones/${randomUUID()}`, clientHeaders)).status).toBe(404);
  });

  it("keeps the ADMIN routes limited to the admin's own projects", async () => {
    expect((await get(`/pensiones/proyecto/${activeProjectId}`, adminHeaders)).status).toBe(403);
    expect((await get(`/pensiones/${activePensionId}`, adminHeaders)).status).toBe(403);
  });
});

describe("the client's passes carry the names the app shows", () => {
  type MobilePass = { id: string; pension: string; pensionNombre: string; proyecto: string; proyectoNombre: string; usuario?: string };
  const names = { pensionNombre: `App activa ${tag}`, proyectoNombre: `App activo ${tag}` };
  let passId = "";

  it("precontracts a free pass and returns it with its pension and parking names", async () => {
    const res = await fetchContract(`${api}/mobile/pension-pass/precontract`, {
      method: "POST",
      headers: { ...clientHeaders, "Content-Type": "application/json", "Idempotency-Key": `app-pre-${tag}-000000000000` },
      body: JSON.stringify({ pensionId: activePensionId, contractMonths: 1 }),
    });
    expect(res.status).toBe(200);
    const { pensionPass } = await res.json() as { pensionPass: MobilePass };
    passId = pensionPass.id;
    expect(pensionPass).toMatchObject({ usuario: clientId, pension: activePensionId, pensionNombre: names.pensionNombre, proyecto: activeProjectId, proyectoNombre: names.proyectoNombre });
  });

  it("lists and shows the client's pass with the same names", async () => {
    const list = await (await get("/mobile/pension-pass/me", clientHeaders)).json() as { items: MobilePass[]; total: number };
    expect(list.total).toBe(1);
    expect(list.items[0]).toMatchObject({ id: passId, pensionNombre: names.pensionNombre, proyecto: activeProjectId, proyectoNombre: names.proyectoNombre });
    const detail = await (await get(`/mobile/pension-pass/${passId}`, clientHeaders)).json() as { pensionPass: MobilePass };
    expect(detail.pensionPass).toMatchObject({ id: passId, pensionNombre: names.pensionNombre, proyectoNombre: names.proyectoNombre });
  });
});
