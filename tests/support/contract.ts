import { expect } from "vitest";
import type { ZodType } from "zod";
import { openApiDocument } from "../../src/presentation/openapi/document";
import { createResponseValidator, findSpecPath } from "./published-response";

let validatePublished: ReturnType<typeof createResponseValidator> | undefined;

export const expectPublishedResponse = (res: Response, method: string, specPath: string) => {
  validatePublished ??= createResponseValidator(JSON.parse(JSON.stringify(openApiDocument())));
  return validatePublished(res, method, specPath);
};

// Comprueba cada respuesta de las suites de contrato, incluso si luego solo se consulta el status.
export const fetchContract = async (url: string, init: RequestInit = {}, publishedPath?: string) => {
  const specPath = publishedPath ?? findSpecPath(openApiDocument(), new URL(url).pathname, init.method ?? "GET");
  const res = await fetch(url, init);
  await expectPublishedResponse(res, init.method ?? "GET", specPath);
  return res;
};

export const expectContract = async <T extends ZodType>(res: Response, method: string, specPath: string, schema: T) => {
  await expectPublishedResponse(res, method, specPath);
  const body: unknown = await res.clone().json();
  const parsed = schema.parse(body);
  expect(parsed).toEqual(body);
  return parsed;
};
