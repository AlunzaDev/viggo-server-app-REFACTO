import express from "express";
import { randomUUID } from "node:crypto";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { JwtPlugin } from "../../src/config/plugins/jwt.plugin";
import { PostgresDatabase } from "../../src/data/postgres";
import { AppRoutes } from "../../src/presentation/routes/routes";
import { fetchContract } from "../support/contract";

type PaymentListBody = { items: { id: string; type: string; status: string }[]; total: number };

const db = () => PostgresDatabase.client;
const tag = randomUUID().slice(0, 8);
const userIds: string[] = [];
const projectIds: string[] = [];
const paymentIds: string[] = [];
const tokens: Record<string, string> = {};
let profileId = "";
let server: Server;
let api = "";

const user = async (name: string, rol: "ADMIN_ROLE" | "SUPER_ROLE", parkings: string[]) => {
  const created = await db().usuario.create({ data: {
    nombre: "Pagos", apellido: name, correo: `payments-${name}-${tag}@example.test`, telefono: `pay${name}${tag}`,
    password: "unused", emailValidated: true, rol, allowedApps: ["ADMIN_WEB"],
    appPermissions: { create: { app: "ADMIN_WEB", permissionProfileId: profileId } },
    parkings: { create: parkings.map((proyectoId) => ({ proyectoId })) },
  } });
  userIds.push(created.id);
  tokens[name] = String(await JwtPlugin.generateToken({ id: created.id, app: "ADMIN_WEB" }));
  return created.id;
};

const paymentsSeenBy = async (name: string, path = "/payments", query = "") => {
  const res = await fetchContract(`${api}${path}${query}`, { headers: { Authorization: `Bearer ${tokens[name]}` } });
  const body = await res.json() as PaymentListBody;
  return { status: res.status, body, ids: Array.isArray(body.items) ? body.items.map((item) => item.id).sort() : [] };
};

const createPayment = async (usuarioId: string, type: "ticket" | "pension" | "external", status: "succeeded" | "pending" | "failed", proyectoId: string | null) => {
  const payment = await db().payment.create({ data: {
    usuarioId,
    type,
    concept: `Pago ${type} ${tag}`,
    amount: 100,
    currency: "MXN",
    status,
    paidAt: new Date(),
    referenceType: type,
    referenceId: randomUUID(),
    proyectoId,
    parkingName: proyectoId ? `Proyecto ${proyectoId}` : "",
    parkingCity: "Morelia",
  } });
  paymentIds.push(payment.id);
  return payment.id;
};

beforeAll(async () => {
  await PostgresDatabase.connect({ databaseUrl: process.env.DATABASE_URL!, poolMax: 4 });
  profileId = (await db().permissionProfile.create({ data: { app: "ADMIN_WEB", nombre: `payments-${tag}`, modules: ["payments"] } })).id;
  for (const letter of ["a", "b"]) {
    const projectId = (await db().proyecto.create({ data: { nombre: `Pagos ${letter} ${tag}`, ciudad: "Morelia", identificador: `payments-${letter}-${tag}`, coordinates: [0, 0] } })).id;
    projectIds.push(projectId);
  }
  const payerId = await user("payer", "ADMIN_ROLE", []);
  const otherId = await user("other", "ADMIN_ROLE", []);
  await user("admin", "ADMIN_ROLE", [projectIds[0]]);
  await user("empty", "ADMIN_ROLE", []);
  await user("super", "SUPER_ROLE", []);
  await createPayment(payerId, "pension", "pending", projectIds[1]);
  await createPayment(otherId, "ticket", "succeeded", projectIds[0]);
  await createPayment(otherId, "external", "failed", null);
  const app = express();
  app.use(express.json());
  app.use(AppRoutes.routes);
  server = app.listen(0, "127.0.0.1");
  await new Promise<void>((resolve) => server.once("listening", resolve));
  api = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
});

afterAll(async () => {
  if (server) await new Promise<void>((resolve) => server.close(() => resolve()));
  await db().payment.deleteMany({ where: { id: { in: paymentIds } } });
  await db().usuario.deleteMany({ where: { id: { in: userIds } } });
  await db().proyecto.deleteMany({ where: { id: { in: projectIds } } });
  await db().permissionProfile.deleteMany({ where: { id: profileId } });
  await PostgresDatabase.disconnect();
});

describe("GET /api/payments administrative list", () => {
  it("lets SUPER_ROLE see payments from other users, including payments without a project", async () => {
    const { status, body, ids } = await paymentsSeenBy("super", "/payments", `?search=${tag}`);
    expect(status).toBe(200);
    expect(ids).toEqual([...paymentIds].sort());
    expect(body.total).toBe(3);
  });

  it("limits ADMIN_ROLE to payments from assigned projects", async () => {
    const { status, body, ids } = await paymentsSeenBy("admin");
    expect(status).toBe(200);
    expect(ids).toEqual([paymentIds[1]]);
    expect(body.total).toBe(1);
  });

  it("returns an empty list to an ADMIN_ROLE without assigned projects", async () => {
    const { status, body } = await paymentsSeenBy("empty");
    expect(status).toBe(200);
    expect(body).toEqual({ items: [], total: 0 });
  });

  it("keeps type and status filters working", async () => {
    const { status, body, ids } = await paymentsSeenBy("super", "/payments", `?search=${tag}&type=ticket&status=succeeded`);
    expect(status).toBe(200);
    expect(ids).toEqual([paymentIds[1]]);
    expect(body.total).toBe(1);
  });

  it("filters payments by projectId", async () => {
    const { status, body, ids } = await paymentsSeenBy("super", "/payments", `?projectId=${projectIds[0]}`);
    expect(status).toBe(200);
    expect(ids).toEqual([paymentIds[1]]);
    expect(body.total).toBe(1);
  });

  it("rejects an ADMIN_ROLE requesting a project outside its scope", async () => {
    const { status } = await paymentsSeenBy("admin", "/payments", `?projectId=${projectIds[1]}`);
    expect(status).toBe(403);
  });

  it("rejects an invalid projectId", async () => {
    const { status } = await paymentsSeenBy("super", "/payments", "?projectId=invalid");
    expect(status).toBe(400);
  });

  it("keeps /history limited to the authenticated user", async () => {
    const { status, body, ids } = await paymentsSeenBy("payer", "/payments/history");
    expect(status).toBe(200);
    expect(ids).toEqual([paymentIds[0]]);
    expect(body.total).toBe(1);
  });
});
