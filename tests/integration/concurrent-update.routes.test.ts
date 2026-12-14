import express from "express";
import { randomUUID } from "node:crypto";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { JwtPlugin } from "../../src/config/plugins/jwt.plugin";
import { PostgresDatabase } from "../../src/data/postgres";
import { AppRoutes } from "../../src/presentation/routes/routes";
import { fetchContract } from "../support/contract";

type Body = Record<string, { updatedAt?: number } & Record<string, unknown>> & { code?: string };

const db = () => PostgresDatabase.client;
const tag = randomUUID().slice(0, 8);
let profileId = "";
let actorId = "";
let projectId = "";
let targetUserId = "";
let moduleId = "";
let pensionId = "";
let passId = "";
let editedProfileId = "";
let providerId = "";
let server: Server;
let api = "";
let headers: Record<string, string> = {};

const patch = async (path: string, body: Record<string, unknown>) => {
  const res = await fetchContract(`${api}${path}`, {
    method: "PATCH",
    headers: { ...headers, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  return { status: res.status, body: await res.json() as Body };
};

/**
 * Saves three times: without expectedUpdatedAt, with the value just read, and with a stale one.
 * The stale save must answer 409 and leave the second save in place.
 */
const expectVersionedEdit = async (
  path: string,
  key: string,
  field: string,
  values: [unknown, unknown, unknown],
  readField: () => Promise<unknown>,
) => {
  const plain = await patch(path, { [field]: values[0] });
  expect(plain.status).toBe(200);
  const read = plain.body[key]?.updatedAt;
  expect(typeof read).toBe("number");

  const fresh = await patch(path, { [field]: values[1], expectedUpdatedAt: read });
  expect(fresh.status).toBe(200);
  expect(fresh.body[key]?.updatedAt).toBeGreaterThan(read!);

  const stale = await patch(path, { [field]: values[2], expectedUpdatedAt: read });
  expect(stale.status).toBe(409);
  expect(stale.body.code).toBe("CONCURRENT_UPDATE");
  expect(await readField()).toEqual(values[1]);
};

beforeAll(async () => {
  await PostgresDatabase.connect({ databaseUrl: process.env.DATABASE_URL!, poolMax: 4 });
  profileId = (await db().permissionProfile.create({ data: {
    app: "ADMIN_WEB", nombre: `concurrencia-${tag}`,
    modules: ["users", "permissionProfiles", "pensions", "pensionPasses", "modules", "projects"],
  } })).id;
  actorId = (await db().usuario.create({ data: {
    nombre: "Concurrencia", apellido: "Actor", correo: `concurrent-${tag}@example.test`, telefono: `cc${tag}`,
    password: "unused", emailValidated: true, rol: "SUPER_ROLE", allowedApps: ["ADMIN_WEB"],
    appPermissions: { create: { app: "ADMIN_WEB", permissionProfileId: profileId } },
  } })).id;
  targetUserId = (await db().usuario.create({ data: {
    nombre: "Concurrencia", apellido: "Destino", correo: `concurrent-target-${tag}@example.test`, telefono: `ct${tag}`,
    password: "unused", emailValidated: true, rol: "CLIENT_ROLE",
  } })).id;
  projectId = (await db().proyecto.create({ data: { nombre: `Concurrencia ${tag}`, ciudad: "GDL", identificador: `cc-${tag}`, coordinates: [0, 0] } })).id;
  moduleId = (await db().modulo.create({ data: {
    proyectoId: projectId, nombre: `Entrada ${tag}`, tipo: "ENTRADA", identificador: `cc-entrada-${tag}`,
    submodulos: { create: { submoduloId: "qr", nombre: "Lector", tipo: "QR_SCANNER" } },
  } })).id;
  pensionId = (await db().pension.create({ data: { proyectoId: projectId, nombre: `Concurrencia ${tag}`, precio: 10 } })).id;
  passId = (await db().pensionPass.create({ data: { pensionId, name: `cc-${tag}`, idPass: `cc-${tag}` } })).id;
  editedProfileId = (await db().permissionProfile.create({ data: { app: "ADMIN_WEB", nombre: `concurrencia-editado-${tag}`, modules: ["users"] } })).id;
  providerId = (await db().paymentProvider.create({ data: { nombre: `Concurrencia ${tag}` } })).id;
  headers = { Authorization: `Bearer ${String(await JwtPlugin.generateToken({ id: actorId, app: "ADMIN_WEB" }))}` };
  const app = express();
  app.use(express.json());
  app.use(AppRoutes.routes);
  server = app.listen(0, "127.0.0.1");
  await new Promise<void>((resolve) => server.once("listening", resolve));
  api = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
});

afterAll(async () => {
  // A super admin left behind would leak into the sync snapshot tests, so clean up even if beforeAll failed halfway.
  if (server) await new Promise<void>((resolve) => server.close(() => resolve()));
  const created = (...ids: string[]) => ids.filter(Boolean);
  await db().paymentProvider.deleteMany({ where: { id: { in: created(providerId) } } });
  await db().permissionProfile.deleteMany({ where: { id: { in: created(editedProfileId) } } });
  await db().pensionPass.deleteMany({ where: { id: { in: created(passId) } } });
  await db().pension.deleteMany({ where: { id: { in: created(pensionId) } } });
  await db().modulo.deleteMany({ where: { id: { in: created(moduleId) } } });
  await db().proyecto.deleteMany({ where: { id: { in: created(projectId) } } });
  await db().usuario.deleteMany({ where: { id: { in: created(actorId, targetUserId) } } });
  await db().permissionProfile.deleteMany({ where: { id: { in: created(profileId) } } });
  await PostgresDatabase.disconnect();
});

describe("PATCH /api/proyectos/:id", () => {
  it("saves without expectedUpdatedAt, with the value read, and answers 409 to a stale one", async () => {
    await expectVersionedEdit(`/proyectos/${projectId}`, "proyecto", "ciudad", ["Uno", "Dos", "Tres"],
      async () => (await db().proyecto.findUniqueOrThrow({ where: { id: projectId } })).ciudad);
  });

  it("rejects an expectedUpdatedAt that is not epoch ms", async () => {
    const res = await patch(`/proyectos/${projectId}`, { ciudad: "Cuatro", expectedUpdatedAt: "ayer" });
    expect(res.status).toBe(400);
  });
});

describe("PATCH /api/usuarios/:id", () => {
  it("saves without expectedUpdatedAt, with the value read, and answers 409 to a stale one", async () => {
    await expectVersionedEdit(`/usuarios/${targetUserId}`, "usuario", "apellido", ["Uno", "Dos", "Tres"],
      async () => (await db().usuario.findUniqueOrThrow({ where: { id: targetUserId } })).apellido);
  });

  it("still needs a real field besides expectedUpdatedAt", async () => {
    const res = await patch(`/usuarios/${targetUserId}`, { expectedUpdatedAt: Date.now() });
    expect(res.status).toBe(400);
  });
});

describe("PATCH /api/modulos/:id", () => {
  it("saves without expectedUpdatedAt, with the value read, and answers 409 to a stale one", async () => {
    await expectVersionedEdit(`/modulos/${moduleId}`, "modulo", "ubicacion", ["Uno", "Dos", "Tres"],
      async () => (await db().modulo.findUniqueOrThrow({ where: { id: moduleId } })).ubicacion);
  });
});

describe("PATCH /api/modulos/:id/submodulos/:submoduloId", () => {
  it("saves without expectedUpdatedAt, with the value read, and answers 409 to a stale one", async () => {
    const submodule = (nombre: string) => ({ nombre, tipo: "QR_SCANNER" });
    const readName = async () => (await db().submodulo.findFirstOrThrow({ where: { moduloId: moduleId, submoduloId: "qr" } })).nombre;
    const plain = await patch(`/modulos/${moduleId}/submodulos/qr`, submodule("Uno"));
    expect(plain.status).toBe(200);
    const read = plain.body.submodulo?.updatedAt;
    expect(typeof read).toBe("number");
    const fresh = await patch(`/modulos/${moduleId}/submodulos/qr`, { ...submodule("Dos"), expectedUpdatedAt: read });
    expect(fresh.status).toBe(200);
    const stale = await patch(`/modulos/${moduleId}/submodulos/qr`, { ...submodule("Tres"), expectedUpdatedAt: read });
    expect(stale.status).toBe(409);
    expect(stale.body.code).toBe("CONCURRENT_UPDATE");
    expect(await readName()).toBe("Dos");
  });
});

describe("PATCH /api/pensiones/:id", () => {
  it("saves without expectedUpdatedAt, with the value read, and answers 409 to a stale one", async () => {
    await expectVersionedEdit(`/pensiones/${pensionId}`, "pension", "descripcion", ["Uno", "Dos", "Tres"],
      async () => (await db().pension.findUniqueOrThrow({ where: { id: pensionId } })).descripcion);
  });
});

describe("PATCH /api/pension-pass/:id", () => {
  it("saves without expectedUpdatedAt, with the value read, and answers 409 to a stale one", async () => {
    await expectVersionedEdit(`/pension-pass/${passId}`, "pensionPass", "name", [`uno-${tag}`, `dos-${tag}`, `tres-${tag}`],
      async () => (await db().pensionPass.findUniqueOrThrow({ where: { id: passId } })).name);
  });
});

describe("PATCH /api/permission-profiles/:id", () => {
  it("saves without expectedUpdatedAt, with the value read, and answers 409 to a stale one", async () => {
    await expectVersionedEdit(`/permission-profiles/${editedProfileId}`, "profile", "descripcion", ["Uno", "Dos", "Tres"],
      async () => (await db().permissionProfile.findUniqueOrThrow({ where: { id: editedProfileId } })).descripcion);
  });
});

describe("PATCH /api/payment-providers/:id", () => {
  it("saves without expectedUpdatedAt, with the value read, and answers 409 to a stale one", async () => {
    await expectVersionedEdit(`/payment-providers/${providerId}`, "proveedor", "nombre", [`Uno ${tag}`, `Dos ${tag}`, `Tres ${tag}`],
      async () => (await db().paymentProvider.findUniqueOrThrow({ where: { id: providerId } })).nombre);
  });
});
