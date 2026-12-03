import * as assert from "node:assert/strict";
import { describe, it } from "vitest";
import { createResponseValidator, findSpecPath } from "../support/published-response";

const doc = {
  components: {
    schemas: {
      Item: {
        type: "object",
        properties: { id: { type: "string" }, amount: { type: ["number", "null"] }, date: { type: "string", format: "date-time" } },
        required: ["id", "amount", "date"],
        additionalProperties: false,
      },
    },
  },
  paths: {
    "/api/items/{id}": { get: { responses: { 200: { content: { "application/json": { schema: { $ref: "#/components/schemas/Item" } } } } } } },
    "/api/items/count": { get: { responses: { 200: { content: { "application/json": { schema: { type: "integer" } } } } } } },
    "/api/html": { get: { responses: { 400: { content: { "text/html": { schema: { type: "string" } } } } } } },
    "/api/empty": { get: { responses: { 401: { description: "Sin cuerpo" } } } },
    "/api/file": { get: { responses: { 200: { content: { "application/octet-stream": { schema: { type: "string", format: "binary" } } } } } } },
  },
};
const path = "/api/items/{id}";
const item = { id: "x", amount: 12, date: "2026-12-01T12:00:00Z" };
const json = (body: unknown, status = 200) => Response.json(body, { status });

const validate = createResponseValidator(doc);

describe("#167 - respuestas HTTP contra el OpenAPI publicado", () => {
  it("resuelve referencias locales y no consume ni modifica la respuesta original", async () => {
    const res = json(item);
    await validate(res, "GET", path);
    assert.deepEqual(await res.json(), item);
    await validate(json({ ...item, amount: null }), "get", path);
  });

  it("rechaza campos ausentes, tipos incorrectos, extras y formatos inválidos", async () => {
    for (const invalid of [
      { id: item.id, date: item.date },
      { ...item, amount: "12" },
      { ...item, secreto: true },
      { ...item, date: "ayer" },
    ]) {
      await assert.rejects(validate(json(invalid), "get", path), /cuerpo fuera del spec/);
    }
  });

  it("rechaza estado, operación o medio no documentados", async () => {
    await assert.rejects(validate(json(item, 201), "get", path), /estado no documentado/);
    await assert.rejects(validate(json(item), "post", path), /operación no documentada/);
    await assert.rejects(validate(new Response("texto"), "get", path), /Content-Type no documentado/);
  });

  it("resuelve rutas estáticas antes de los parámetros y acepta barra final", () => {
    assert.equal(findSpecPath(doc, "/api/items/count"), "/api/items/count");
    assert.equal(findSpecPath(doc, "/api/items/123/"), path);
    assert.throws(() => findSpecPath(doc, "/api/otra"), /no está en el spec/);
  });

  it("elige una operación por método al resolver la ruta concreta", () => {
    const methods = { paths: { "/api/items/count": { get: {} }, "/api/items/{id}": { post: {} } } };
    assert.equal(findSpecPath(methods, "/api/items/count", "POST"), path);
    assert.equal(findSpecPath(methods, "/api/items/count", "GET"), "/api/items/count");
  });

  it("valida HTML, archivos y respuestas sin cuerpo", async () => {
    await validate(new Response("<p>Inválido</p>", { status: 400, headers: { "content-type": "text/html; charset=utf-8" } }), "get", "/api/html");
    await validate(new Response(null, { status: 401 }), "get", "/api/empty");
    await assert.rejects(validate(new Response("error", { status: 401 }), "get", "/api/empty"), /debía estar vacía/);
    const binary = { headers: { "content-type": "application/octet-stream" } };
    await validate(new Response(new Uint8Array([80, 75]), binary), "get", "/api/file");
    await assert.rejects(validate(new Response(null, binary), "get", "/api/file"), /archivo vacío/);
  });
});
