import SwaggerParser from "@apidevtools/swagger-parser";
import type { OpenAPI } from "openapi-types";
import { describe, expect, it } from "vitest";
import { buildOpenApiDocument, openApiDocument } from "../../src/presentation/openapi/document";
import { ACCESS, defineRoute, jsonBody, jsonResponse, securityFor } from "../../src/presentation/openapi/common";
import { coverageReport, toSpecKey } from "../../src/presentation/openapi/coverage";
import { z } from "../../src/presentation/openapi/zod";
import { routeInventory } from "../../src/presentation/routes/route-inventory";
import { AppRoutes } from "../../src/presentation/routes/routes";

const fixture = () => buildOpenApiDocument([(registry) => registry.registerPath(defineRoute({
  method: "get", path: "/api/example/{id}", summary: "Ejemplo", access: ACCESS.session,
  request: { params: z.object({ id: z.string() }) }, responses: { 200: jsonResponse(z.object({ id: z.string() }), "Ejemplo") },
}))]);

describe("Contrato OpenAPI 3.1", () => {
  it("genera un documento válido", async () => {
    const doc = openApiDocument();
    expect(doc.openapi).toBe("3.1.0");
    expect(doc.info.title).toBe("VIGGO ADMINISTRATIVO API");
    await SwaggerParser.validate(structuredClone(doc) as OpenAPI.Document);
  });

  it("cobertura total de Express y coincidencia del acceso", () => {
    const report = coverageReport(openApiDocument(), routeInventory(AppRoutes.routes));
    expect(report).toEqual({ undocumented: [], accessMismatch: [], documentedNotInRouter: [] });
  });

  it("todas las operaciones publicadas existen y tienen el acceso correcto", () => {
    const report = coverageReport(openApiDocument(), routeInventory(AppRoutes.routes));
    expect(report.accessMismatch).toEqual([]);
    expect(report.documentedNotInRouter).toEqual([]);
  });

  it("normaliza parámetros y barras finales", () => {
    expect(toSpecKey("GET /api/example/:id/")).toBe("GET /api/example/{id}");
  });

  it("distingue rutas sin documento, huérfanas y acceso incorrecto", () => {
    const doc = fixture();
    expect(coverageReport(doc, new Map([["GET /api/example/:id", ACCESS.session]]))).toEqual({ undocumented: [], accessMismatch: [], documentedNotInRouter: [] });
    expect(coverageReport(doc, new Map([["GET /api/other", ACCESS.public]]))).toEqual({ undocumented: ["GET /api/other"], accessMismatch: [], documentedNotInRouter: ["GET /api/example/{id}"] });
    expect(coverageReport(doc, new Map([["GET /api/example/:id", ACCESS.public]])).accessMismatch).toEqual(["GET /api/example/:id"]);
    const op = doc.paths?.["/api/example/{id}"]?.get;
    if (!op) throw new Error("Operación no encontrada");
    op.security = [];
    expect(coverageReport(doc, new Map([["GET /api/example/:id", ACCESS.session]])).accessMismatch).toEqual(["GET /api/example/:id"]);
  });

  it("define los medios de autenticación como alternativas o requisitos conjuntos", () => {
    expect(securityFor(ACCESS.public)).toEqual([]);
    expect(securityFor(ACCESS.session)).toEqual([{ bearerAuth: [] }, { tokenHeader: [] }]);
    expect(securityFor(ACCESS.installation)).toEqual([{ installationToken: [], installationId: [] }]);
    expect(securityFor(ACCESS.linkToken)).toEqual([{ linkToken: [], installationId: [] }]);
    expect(securityFor(ACCESS.stripeSignature)).toEqual([{ stripeSignature: [] }]);
  });

  it("agrega errores comunes sin sustituir las respuestas explícitas", () => {
    const route = defineRoute({ method: "post", path: "/example", access: ACCESS.session, request: jsonBody(z.object({})), errors: [429], responses: { 200: jsonResponse(z.object({}), "Éxito"), 503: jsonResponse(z.object({ status: z.string() }), "Diagnóstico") } });
    expect(Object.keys(route.responses).sort()).toEqual(["200", "400", "401", "403", "413", "429", "500", "503"]);
    expect(route.responses[503]).toMatchObject({ description: "Diagnóstico" });
  });
});
