import express from "express";
import multer from "multer";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { CreateProjectSchema } from "../../src/domain/dtos/parking/create-project.dto";
import { UpdateProjectSchema } from "../../src/domain/dtos/parking/update-project.dto";
import { ModuleListQuerySchema } from "../../src/domain/dtos/parking/module-list-query.dto";
import { CreatePaymentProviderSchema } from "../../src/domain/dtos/parking/payment-provider.dto";
import { normalizeProjectBody } from "../../src/presentation/middlewares/project-body.middleware";
import { normalizeProviderBody } from "../../src/presentation/middlewares/provider-body.middleware";
import { validate } from "../../src/presentation/middlewares/validate.middleware";

let server: Server;
let base: string;
let directory: string;

beforeAll(async () => {
  directory = await fs.mkdtemp(path.join(os.tmpdir(), "viggo-parking-validation-"));
  const app = express();
  app.use(express.json());
  const upload = multer({ dest: directory });
  app.post("/projects", upload.single("image"), normalizeProjectBody(), validate({ body: CreateProjectSchema, unknownBody: "ignore" }), (req, res) => { res.json(req.body); });
  app.patch("/projects", upload.single("image"), normalizeProjectBody(true), validate({ body: UpdateProjectSchema, unknownBody: "ignore" }), (req, res) => { res.json(req.body); });
  app.post("/providers", upload.single("logo"), normalizeProviderBody, validate({ body: CreatePaymentProviderSchema, unknownBody: "ignore" }), (req, res) => { res.json(req.body); });
  app.get("/modules", validate({ query: ModuleListQuerySchema }), (req, res) => { res.json(req.query); });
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

const form = (fields: Record<string, string>, file?: string) => {
  const data = new FormData();
  for (const [key, value] of Object.entries(fields)) data.append(key, value);
  if (file) data.append(file, new Blob(["image"], { type: "image/png" }), "image.png");
  return data;
};
const clearDirectory = async () => Promise.all((await fs.readdir(directory)).map((name) => fs.rm(path.join(directory, name))));

describe("Parking validation middleware", () => {
  it("normalizes multipart projects and gives precedence to the uploaded image", async () => {
    try {
      const reply = await fetch(`${base}/projects`, { method: "POST", body: form({ nombre: " Centro ", descripcion: "Principal", estado: "0", capacidad: "42", coordinates: '["1","2"]', remoteSupport: '{"provider":"RUSTDESK","groupId":" group "}', img: "other" }, "image") });
      expect(reply.status).toBe(200);
      const data = await reply.json() as { img?: string };
      expect(data).toMatchObject({ nombre: "Centro", estado: false, capacidad: 42, coordinates: [1, 2], remoteSupport: { provider: "RUSTDESK", enabled: true, groupId: "group" } });
      expect(data.img).toMatch(/^\/uploads\/projects\//);
      expect(await fs.readdir(directory)).toHaveLength(1);
    } finally { await clearDirectory(); }
  });

  it("retains clearImage on update without exposing the flag", async () => {
    const reply = await fetch(`${base}/projects`, { method: "PATCH", body: form({ clearImage: "yes", estado: "off", capacidad: "" }) });
    expect(reply.status).toBe(200);
    expect(await reply.json()).toEqual({ img: "", estado: false, capacidad: null });
  });

  it("removes uploads if the project DTO fails", async () => {
    const reply = await fetch(`${base}/projects`, { method: "POST", body: form({ externalParkingId: "id" }, "image") });
    expect(reply.status).toBe(400);
    expect(await reply.json()).toMatchObject({ message: "'paymentProviderId' es requerido cuando se captura 'externalParkingId'", error: "'paymentProviderId' es requerido cuando se captura 'externalParkingId'", code: "VALIDATION_ERROR", details: { fields: [{ field: "paymentProviderId", message: "'paymentProviderId' es requerido cuando se captura 'externalParkingId'" }] } });
    expect(await fs.readdir(directory)).toEqual([]);
  });

  it("normalizes a provider logo and preserves mapping text and numeric conversions", async () => {
    try {
      const reply = await fetch(`${base}/providers`, { method: "POST", body: form({ nombre: "Externo", active: "false", timeoutMs: "2500", apiMapping: '{"custom":true}' }, "logo") });
      expect(reply.status).toBe(200);
      const data = await reply.json() as { logo?: string };
      expect(data).toMatchObject({ nombre: "Externo", active: false, timeoutMs: 2500, apiMapping: { custom: true } });
      expect(data.logo).toMatch(/^\/uploads\/providers\//);
    } finally { await clearDirectory(); }
  });

  it("removes an uploaded logo when apiMapping is invalid", async () => {
    const reply = await fetch(`${base}/providers`, { method: "POST", body: form({ nombre: "Externo", apiMapping: "{" }, "logo") });
    expect(reply.status).toBe(400);
    expect(await reply.json()).toMatchObject({ message: "'apiMapping' debe ser JSON valido", code: "VALIDATION_ERROR", details: { fields: [{ field: "apiMapping", message: "'apiMapping' debe ser JSON valido" }] } });
    expect(await fs.readdir(directory)).toEqual([]);
  });

  it("writes validated query values in Express 5 and retains pagination", async () => {
    const reply = await fetch(`${base}/modules?tipos=ENTRADA&tipos=SALIDA&estado=false&page=2&limit=5&extra=discard`);
    expect(reply.status).toBe(200);
    expect(await reply.json()).toEqual({ tipos: ["ENTRADA", "SALIDA"], estado: false, search: "", page: "2", limit: "5" });
  });
});
