import * as assert from "node:assert/strict";
import Ajv2020, { type AnySchema, type ValidateFunction } from "ajv/dist/2020";
import addFormats from "ajv-formats";

type Media = { schema?: AnySchema };
type ResponseSpec = { content?: Record<string, Media>; $ref?: string };
type Operation = { responses?: Record<string, ResponseSpec> };
export type ResponseDocument = {
  paths?: Record<string, unknown>;
  components?: object;
};

const segments = (path: string) => path.replace(/\/$/, "").split("/");
const parameter = (segment: string) => /^\{[^{}]+\}$/.test(segment);

export const findSpecPath = (doc: ResponseDocument, pathname: string, method?: string): string => {
  const parts = segments(pathname);
  const matches = Object.keys(doc.paths ?? {}).filter((path) => {
    if (method && !(doc.paths?.[path] as Record<string, unknown> | undefined)?.[method.toLowerCase()]) return false;
    const pattern = segments(path);
    return pattern.length === parts.length && pattern.every((part, i) => part === parts[i] || (parameter(part) && !!parts[i]));
  });
  matches.sort((a, b) => {
    const left = segments(a);
    const right = segments(b);
    for (let i = 0; i < left.length; i++) {
      const order = Number(parameter(left[i])) - Number(parameter(right[i]));
      if (order) return order;
    }
    return 0;
  });
  assert.ok(matches[0], `${pathname} no está en el spec`);
  return matches[0];
};

const resolveResponse = (doc: ResponseDocument, response: ResponseSpec): ResponseSpec => {
  const seen = new Set<string>();
  while (response.$ref) {
    const ref = response.$ref;
    assert.ok(ref.startsWith("#/"), `Referencia de respuesta externa no soportada: ${ref}`);
    assert.ok(!seen.has(ref), `Referencia circular de respuesta: ${ref}`);
    seen.add(ref);
    let target: unknown = doc;
    for (const token of ref.slice(2).split("/")) {
      const key = decodeURIComponent(token).replace(/~1/g, "/").replace(/~0/g, "~");
      assert.ok(target && typeof target === "object" && Object.prototype.hasOwnProperty.call(target, key), `Referencia de respuesta no encontrada: ${ref}`);
      target = (target as Record<string, unknown>)[key];
    }
    assert.ok(target && typeof target === "object", `Referencia de respuesta inválida: ${ref}`);
    response = target as ResponseSpec;
  }
  return response;
};

export const createResponseValidator = (doc: ResponseDocument) => {
  const ajv = new Ajv2020({ strict: false, allErrors: true });
  addFormats(ajv);
  ajv.addFormat("binary", true);
  const validators = new Map<string, ValidateFunction>();

  return async (res: Response, method: string, specPath: string): Promise<void> => {
    const label = `${method.toUpperCase()} ${specPath} -> ${res.status}`;
    const item = doc.paths?.[specPath] as Record<string, Operation> | undefined;
    const operation = item?.[method.toLowerCase()];
    assert.ok(operation?.responses, `${label}: operación no documentada`);
    const status = String(res.status);
    const response = operation.responses[status] ?? operation.responses[`${status[0]}XX`];
    assert.ok(response, `${label}: estado no documentado`);
    const { content } = resolveResponse(doc, response);
    if (!content || !Object.keys(content).length) {
      assert.equal(await res.clone().text(), "", `${label}: la respuesta debía estar vacía`);
      return;
    }

    const media = res.headers.get("content-type")?.split(";")[0].trim().toLowerCase() ?? "";
    const mediaKey = [media, `${media.split("/")[0]}/*`, "*/*"].find((key) => Object.prototype.hasOwnProperty.call(content, key));
    assert.ok(media && mediaKey, `${label}: Content-Type no documentado (${media || "ausente"})`);
    const schema = content[mediaKey].schema;
    assert.ok(schema !== undefined, `${label}: falta el esquema de ${mediaKey}`);

    // No consumir un stream SSE infinito; sus eventos se comprueban en una prueba específica.
    if (media === "text/event-stream") return;
    if (typeof schema === "object" && "format" in schema && schema.format === "binary") {
      assert.ok((await res.clone().arrayBuffer()).byteLength > 0, `${label}: archivo vacío`);
      return;
    }

    const body: unknown = media === "application/json" || media.endsWith("+json")
      ? await res.clone().json()
      : await res.clone().text();
    const key = `${label} ${mediaKey}`;
    let validate = validators.get(key);
    if (!validate) {
      // Conserva las referencias locales #/components/schemas/... del spec 3.1.
      const root: AnySchema = typeof schema === "boolean" ? schema : { ...schema, components: doc.components ?? {} };
      validate = ajv.compile(root);
      validators.set(key, validate);
    }
    assert.ok(validate(body), `${label}: cuerpo fuera del spec: ${ajv.errorsText(validate.errors, { separator: "; " })}`);
  };
};
