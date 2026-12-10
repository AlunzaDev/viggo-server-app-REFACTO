import express from "express";
import multer from "multer";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { z, requiredText, uuid } from "../../src/domain/dtos/shared/zod";
import { validate } from "../../src/presentation/middlewares/validate.middleware";
import { normalizeUserBody } from "../../src/presentation/middlewares/user-body.middleware";
import { CreateUserSchema } from "../../src/domain/dtos/auth/create-user.dto";
import { UpdateUserSchema } from "../../src/domain/dtos/auth/update-user.dto";

const id = "00000000-0000-0000-0000-000000000001";
let server: Server;
let base: string;
let directory: string;

beforeAll(async () => {
  directory = await fs.mkdtemp(path.join(os.tmpdir(), "viggo-validate-"));
  const app = express();
  app.use(express.json());
  app.post("/items/:id", validate({
    params: z.object({ id: uuid("Id inválido") }),
    query: z.object({ limit: z.coerce.number().int().min(1, "Límite inválido").default(10) }),
    body: z.object({ nombre: requiredText("Falta nombre") }),
  }), (req, res) => { res.json({ params: req.params, query: req.query, body: req.body }); });
  const upload = multer({ dest: directory });
  app.post("/upload", upload.single("image"), validate({ body: z.object({ nombre: requiredText("Falta nombre") }) }), (_req, res) => { res.json({ ok: true }); });
  app.post("/upload-many", upload.fields([{ name: "image", maxCount: 2 }]), validate({ body: z.object({ nombre: requiredText("Falta nombre") }) }), (_req, res) => { res.json({ ok: true }); });
  app.post("/users", upload.single("image"), normalizeUserBody(), validate({ body: CreateUserSchema, unknownBody: "ignore" }), (req, res) => { res.json(req.body); });
  app.patch("/users", upload.single("image"), normalizeUserBody(true), validate({ body: UpdateUserSchema, unknownBody: "ignore" }), (req, res) => { res.json(req.body); });
  server = await new Promise<Server>((resolve) => {
    const listening = app.listen(0, "127.0.0.1", () => resolve(listening));
  });
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

afterAll(async () => {
  if (server) {
    server.closeAllConnections();
    await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
  if (directory) await fs.rm(directory, { recursive: true, force: true });
});

const post = (url: string, body?: unknown) => fetch(`${base}${url}`, {
  method: "POST", headers: { "Content-Type": "application/json" },
  body: body === undefined ? undefined : JSON.stringify(body),
});
const form = (fields: Record<string, string> = {}, files = 0) => {
  const data = new FormData();
  for (const [key, value] of Object.entries(fields)) data.append(key, value);
  for (let index = 0; index < files; index++) data.append("image", new Blob(["image"], { type: "image/png" }), `image-${index}.png`);
  return data;
};
const clearDirectory = async () => {
  await Promise.all((await fs.readdir(directory)).map((name) => fs.rm(path.join(directory, name))));
};

describe("validate", () => {
  it("reemplaza params, query y body con valores limpios", async () => {
    const reply = await post(`/items/${id}?limit=5&extra=1`, { nombre: " Ana " });
    expect(reply.status).toBe(200);
    expect(await reply.json()).toEqual({ params: { id }, query: { limit: 5 }, body: { nombre: "Ana" } });
  });
  it("rechaza campos del body que el esquema no declara", async () => {
    const reply = await post(`/items/${id}`, { nombre: "Ana", extra: 1 });
    expect(reply.status).toBe(400);
    expect(await reply.json()).toMatchObject({ message: "Campos no permitidos: extra", code: "VALIDATION_ERROR" });
  });
  it("aplica default en query de Express 5", async () => {
    const reply = await post(`/items/${id}`, { nombre: "Ana" });
    expect(await reply.json()).toEqual({ params: { id }, query: { limit: 10 }, body: { nombre: "Ana" } });
  });
  it("params se valida antes de query y body", async () => {
    const reply = await post("/items/otro?limit=0", {});
    expect(reply.status).toBe(400);
    expect(await reply.json()).toEqual({ ok: false, message: "Id inválido", error: "Id inválido", code: "VALIDATION_ERROR", statusCode: 400, details: { fields: [{ field: "id", message: "Id inválido" }] } });
  });
  it("query se valida antes de body", async () => {
    const reply = await post(`/items/${id}?limit=0`, {});
    expect(reply.status).toBe(400);
    expect(await reply.json()).toMatchObject({ message: "Límite inválido", details: { fields: [{ field: "limit", message: "Límite inválido" }] } });
  });
  it("sin cuerpo responde el mensaje del primer campo", async () => {
    const reply = await post(`/items/${id}`);
    expect(reply.status).toBe(400);
    expect(await reply.json()).toMatchObject({ message: "Falta nombre", details: { fields: [{ field: "nombre", message: "Falta nombre" }] } });
  });
  it("borra el archivo de multer ante body inválido", async () => {
    const reply = await fetch(`${base}/upload`, { method: "POST", body: form({}, 1) });
    expect(reply.status).toBe(400);
    expect(await fs.readdir(directory)).toEqual([]);
  });
  it("borra todos los archivos de multer.fields", async () => {
    const reply = await fetch(`${base}/upload-many`, { method: "POST", body: form({}, 2) });
    expect(reply.status).toBe(400);
    expect(await fs.readdir(directory)).toEqual([]);
  });
  it("no borra el archivo de una petición válida", async () => {
    try {
      const reply = await fetch(`${base}/upload`, { method: "POST", body: form({ nombre: "Ana" }, 1) });
      expect(reply.status).toBe(200);
      expect(await fs.readdir(directory)).toHaveLength(1);
    } finally { await clearDirectory(); }
  });
  it("usuario multipart conserva coerciones y la imagen subida", async () => {
    try {
      const reply = await fetch(`${base}/users`, { method: "POST", body: form({
        nombre: " Ana ", apellido: " Pérez ", correo: " A@B ", telefono: "123", password: "Secreto123",
        coordinates: '["1", "2"]', allowedApps: '["ADMIN_WEB"]', parkings: '[" p "]',
        appPermissions: '[{"app":"ADMIN_WEB","permissionProfileId":" perfil "}]',
        nacimiento: "42", google: "yes", emailValidated: "1", estado: "false", img: "otro",
      }, 1) });
      expect(reply.status).toBe(200);
      const data = await reply.json() as { img?: string };
      expect(data).toMatchObject({ nombre: "Ana", correo: "a@b", coordinates: [1, 2], allowedApps: ["ADMIN_WEB"], parkings: ["p"], appPermissions: [{ app: "ADMIN_WEB", permissionProfileId: "perfil" }], nacimiento: 42, google: true, emailValidated: true, estado: true });
      expect(data.img).toMatch(/^\/uploads\/users\//);
    } finally { await clearDirectory(); }
  });
  it("clearImage conserva la cadena vacía y no llega al DTO", async () => {
    const reply = await fetch(`${base}/users`, { method: "PATCH", body: form({ clearImage: "on" }) });
    expect(reply.status).toBe(200);
    expect(await reply.json()).toEqual({ img: "" });
  });
  it("usuario multipart inválido borra su archivo y conserva mensaje", async () => {
    const reply = await fetch(`${base}/users`, { method: "POST", body: form({}, 1) });
    expect(reply.status).toBe(400);
    expect(await reply.json()).toMatchObject({ message: "'nombre' es requerido", code: "VALIDATION_ERROR" });
    expect(await fs.readdir(directory)).toEqual([]);
  });
});
