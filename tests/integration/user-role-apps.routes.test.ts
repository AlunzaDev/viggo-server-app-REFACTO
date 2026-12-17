import express from "express";
import { randomUUID } from "node:crypto";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { JwtPlugin } from "../../src/config/plugins/jwt.plugin";
import { PostgresDatabase } from "../../src/data/postgres";
import { AppRoutes } from "../../src/presentation/routes/routes";
import { fetchContract } from "../support/contract";

type ResponseBody = {
  message?: string;
  usuario?: { id?: string };
};

const db = () => PostgresDatabase.client;
const tag = randomUUID().slice(0, 8);
let adminProfileId = "";
let operativeProfileId = "";
let actorId = "";
let adminUserId = "";
let clientUserId = "";
let server: Server;
let api = "";
let headers: Record<string, string> = {};

const createUser = async (
  nombre: string,
  rol: string,
  app: string,
  permissionProfileId?: string,
) => {
  const payload = {
    nombre,
    apellido: "Prueba",
    correo: `${nombre.toLowerCase()}-${tag}@example.test`,
    telefono: `${tag}${nombre.length}`,
    password: "Password123",
    rol,
    allowedApps: [app],
    appPermissions: permissionProfileId
      ? [{ app, permissionProfileId }]
      : [],
    parkings: [],
    coordinates: [],
    estado: true,
    google: false,
    emailValidated: true,
  };

  const res = await fetchContract(`${api}/usuarios`, {
    method: "POST",
    headers: { ...headers, "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });

  const body = await res.json() as ResponseBody;
  if (res.status === 201 && body.usuario?.id) {
    if (rol === "ADMIN_ROLE") adminUserId = body.usuario.id;
    if (rol === "CLIENT_ROLE") clientUserId = body.usuario.id;
  }

  return { status: res.status, body };
};

const patchUser = async (id: string, body: Record<string, unknown>) => {
  const res = await fetchContract(`${api}/usuarios/${id}`, {
    method: "PATCH",
    headers: { ...headers, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

  return { status: res.status, body: await res.json() as ResponseBody };
};

beforeAll(async () => {
  await PostgresDatabase.connect({ databaseUrl: process.env.DATABASE_URL!, poolMax: 4 });
  adminProfileId = (await db().permissionProfile.create({
    data: {
      app: "ADMIN_WEB",
      nombre: `roles-admin-${tag}`,
      modules: ["users"],
    },
  })).id;
  operativeProfileId = (await db().permissionProfile.create({
    data: {
      app: "OPERATIVE_WEB",
      nombre: `roles-operative-${tag}`,
      modules: [],
    },
  })).id;
  actorId = (await db().usuario.create({
    data: {
      nombre: "Roles",
      apellido: "Actor",
      correo: `roles-actor-${tag}@example.test`,
      telefono: `ra${tag}`,
      password: "unused",
      emailValidated: true,
      rol: "SUPER_ROLE",
      allowedApps: ["ADMIN_WEB"],
      appPermissions: {
        create: { app: "ADMIN_WEB", permissionProfileId: adminProfileId },
      },
    },
  })).id;
  headers = {
    Authorization: `Bearer ${String(await JwtPlugin.generateToken({ id: actorId, app: "ADMIN_WEB" }))}`,
  };

  const app = express();
  app.use(express.json());
  app.use(AppRoutes.routes);
  server = app.listen(0, "127.0.0.1");
  await new Promise<void>((resolve) => server.once("listening", resolve));
  api = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
});

afterAll(async () => {
  if (server) await new Promise<void>((resolve) => server.close(() => resolve()));
  const created = (...ids: string[]) => ids.filter(Boolean);
  await db().usuario.deleteMany({ where: { id: { in: created(actorId, adminUserId, clientUserId) } } });
  await db().permissionProfile.deleteMany({ where: { id: { in: created(adminProfileId, operativeProfileId) } } });
  await PostgresDatabase.disconnect();
});

describe("POST /api/usuarios: rol y aplicaciones", () => {
  it("rechaza Cliente con Web administrativo", async () => {
    const result = await createUser("ClienteAdmin", "CLIENT_ROLE", "ADMIN_WEB", adminProfileId);
    expect(result.status).toBe(400);
    expect(result.body.message).toBe("El rol Cliente solo puede usar Viggo App");
  });

  it("rechaza Cliente con Web operativo", async () => {
    const result = await createUser("ClienteOperativo", "CLIENT_ROLE", "OPERATIVE_WEB", operativeProfileId);
    expect(result.status).toBe(400);
    expect(result.body.message).toBe("El rol Cliente solo puede usar Viggo App");
  });

  it("permite Cliente con Viggo App", async () => {
    const result = await createUser("ClienteMovil", "CLIENT_ROLE", "OPERATIVE_MOBILE");
    expect(result.status).toBe(201);
  });

  it("permite Administrador con Web administrativo y su perfil", async () => {
    const result = await createUser("AdminWeb", "ADMIN_ROLE", "ADMIN_WEB", adminProfileId);
    expect(result.status).toBe(201);
  });
});

describe("PATCH /api/usuarios/:id: rol y aplicaciones", () => {
  it("rechaza cambiar a Cliente un usuario con Web administrativo", async () => {
    const result = await patchUser(adminUserId, { rol: "CLIENT_ROLE" });
    expect(result.status).toBe(400);
    expect(result.body.message).toBe("El rol Cliente solo puede usar Viggo App");
  });

  it("rechaza asignar Web operativo a un Cliente", async () => {
    const result = await patchUser(clientUserId, {
      allowedApps: ["OPERATIVE_WEB"],
      appPermissions: [
        { app: "OPERATIVE_WEB", permissionProfileId: operativeProfileId },
      ],
    });
    expect(result.status).toBe(400);
    expect(result.body.message).toBe("El rol Cliente solo puede usar Viggo App");
  });
});
