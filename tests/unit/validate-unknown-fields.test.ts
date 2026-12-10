import express from "express";
import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import { z } from "zod";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { validate } from "../../src/presentation/middlewares/validate.middleware";

const Body = z.object({ nombre: z.string(), edad: z.number().optional() });
const Piped = z.object({ nombre: z.string() }).transform((body) => ({ ...body, extra: true }));
const Loose = z.looseObject({ nombre: z.string() });

let server: Server;
let base = "";

beforeAll(async () => {
  const app = express();
  app.use(express.json());
  const echo: express.RequestHandler = (req, res) => res.json(req.body);
  app.post("/strict", validate({ body: Body }), echo);
  app.post("/ignore", validate({ body: Body, unknownBody: "ignore" }), echo);
  app.post("/piped", validate({ body: Piped }), echo);
  app.post("/loose", validate({ body: Loose }), echo);
  server = app.listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

afterAll(async () => {
  await new Promise((resolve) => server.close(resolve));
});

const post = (path: string, body: unknown) =>
  fetch(base + path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });

describe("validate: unknown body fields", () => {
  it("answers 400 listing every field the schema does not declare", async () => {
    const response = await post("/strict", { nombre: "Ana", rol: "x", id: "1" });
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({
      ok: false,
      statusCode: 400,
      code: "VALIDATION_ERROR",
      message: "Campos no permitidos: rol, id",
      details: { fields: [{ field: "rol", message: "Campo no permitido" }, { field: "id", message: "Campo no permitido" }] },
    });
  });

  it("accepts a body with only declared fields", async () => {
    expect((await post("/strict", { nombre: "Ana", edad: 3 })).status).toBe(200);
  });

  it("drops undeclared fields on routes that ignore them", async () => {
    const response = await post("/ignore", { nombre: "Ana", rol: "x" });
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ nombre: "Ana" });
  });

  it("checks the input side of transformed schemas and skips loose schemas", async () => {
    expect((await post("/piped", { nombre: "Ana", rol: "x" })).status).toBe(400);
    expect((await post("/piped", { nombre: "Ana" })).status).toBe(200);
    expect((await post("/loose", { nombre: "Ana", rol: "x" })).status).toBe(200);
  });
});
