import { describe, expect, it } from "vitest";
import { openApiDocument } from "../../src/presentation/openapi/document";

type Schema = { $ref?: string; type?: string | string[]; properties?: Record<string, Schema> };
type Doc = {
  paths?: Record<string, { get?: { responses?: Record<string, { content?: Record<string, { schema?: Schema }> }> } } | undefined>;
  components?: { schemas?: Record<string, Schema> };
};

/** GET responses that carry collections without being a list of records. Each one says why. */
const PENDING_111 = "Pendiente de la #111: se cambia junto con la app Flutter";
const NOT_LISTS: Record<string, string> = {
  "/api/mobile/proyectos": PENDING_111,
  "/api/mobile/pensiones/proyecto/{proyectoId}": PENDING_111,
  "/api/mobile/tickets/history": PENDING_111,
  "/api/mobile/payments/history": PENDING_111,
  "/api/mobile/pension-pass/me": PENDING_111,
  "/api/mobile/pension-pass/{id}/movements": PENDING_111,
  "/api/sync/configuration/{proyectoId}": "Snapshot de configuración con varias colecciones para OPERATIVA",
  "/api/sync/access-snapshot/{proyectoId}": "Snapshot de usuarios y perfiles para OPERATIVA",
  "/api/heartbeat": "Resumen de monitoreo agrupado por proyecto",
  "/api/proyectos/{id}/tarifa": "Tarifa vigente con su historial de versiones",
  "/api/push/preferencias": "Preferencias de avisos del usuario por proyecto",
  "/api/dashboard": "Reporte compuesto del tablero",
  "/api/estadisticas": "Reporte de métricas y cobertura",
  "/api/ocupacion": "Resumen de ocupación agrupado por proyecto",
  "/api/ocupacion/{proyectoId}/hoy": "Ocupación del día por hora",
};

const isArray = (schema: Schema | undefined) =>
  schema?.type === "array" || (Array.isArray(schema?.type) && schema.type.includes("array"));

/** Every GET that answers a collection must answer exactly `{ items, total }`, unless it is a documented exception. */
const listViolations = (doc: Doc, exceptions: Record<string, string>): string[] => {
  const resolve = (schema: Schema | undefined): Schema | undefined => {
    let current = schema;
    while (current?.$ref) current = doc.components?.schemas?.[current.$ref.split("/").pop() ?? ""];
    return current;
  };
  const violations: string[] = [];
  for (const [path, item] of Object.entries(doc.paths ?? {})) {
    if (path in exceptions) continue;
    const schema = resolve(item?.get?.responses?.["200"]?.content?.["application/json"]?.schema);
    if (!schema) continue;
    if (isArray(schema)) {
      violations.push(`GET ${path}: responde un arreglo suelto`);
      continue;
    }
    const keys = Object.keys(schema.properties ?? {});
    const arrays = keys.filter((key) => isArray(resolve(schema.properties?.[key])));
    if (!arrays.length) continue;
    const isList = arrays.length === 1 && arrays[0] === "items" && keys.length === 2 && keys.includes("total");
    if (!isList) violations.push(`GET ${path}: responde { ${keys.join(", ")} } en lugar de { items, total }`);
  }
  return violations;
};

describe("Contrato de listas", () => {
  it("toda lista responde { items, total }, salvo las excepciones documentadas", () => {
    expect(listViolations(openApiDocument() as Doc, NOT_LISTS)).toEqual([]);
  });

  it("las excepciones siguen existiendo en el OpenAPI", () => {
    const paths = Object.keys(openApiDocument().paths ?? {});
    expect(Object.keys(NOT_LISTS).filter((path) => !paths.includes(path))).toEqual([]);
  });

  it("detecta arreglos sueltos, nombres propios y campos de más", () => {
    const response = (schema: Schema) => ({ get: { responses: { 200: { content: { "application/json": { schema } } } } } });
    const array: Schema = { type: "array" };
    const doc: Doc = {
      components: { schemas: { Lista: { type: "object", properties: { items: array, total: { type: "number" } } } } },
      paths: {
        "/ok": response({ $ref: "#/components/schemas/Lista" }),
        "/suelto": response(array),
        "/propio": response({ type: "object", properties: { pensiones: array } }),
        "/doble": response({ type: "object", properties: { items: array, total: { type: "number" }, pagination: { type: "object" } } }),
        "/detalle": response({ type: "object", properties: { id: { type: "string" } } }),
        "/reporte": response({ type: "object", properties: { horas: array } }),
      },
    };
    expect(listViolations(doc, { "/reporte": "Reporte" })).toEqual([
      "GET /suelto: responde un arreglo suelto",
      "GET /propio: responde { pensiones } en lugar de { items, total }",
      "GET /doble: responde { items, total, pagination } en lugar de { items, total }",
    ]);
  });
});
