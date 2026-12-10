import fs from "node:fs";
import type { Request, RequestHandler } from "express";
import type { ZodType } from "zod";
import { ErrorService } from "../helpers/error.service";

type RequestSchemas = {
  params?: ZodType;
  query?: ZodType;
  body?: ZodType;
  /** "ignore" drops undeclared body fields instead of answering 400 (documented per route in docs/arquitectura.md). */
  unknownBody?: "reject" | "ignore";
};

const PARTS = ["params", "query", "body"] as const;

/** Top-level keys of an object schema; null when it accepts any key (loose) or is not an object. */
const objectKeys = (schema: ZodType): Set<string> | null => {
  const def = (schema as unknown as { def?: Record<string, unknown> }).def;
  if (!def) return null;
  if (def.type === "object") {
    const catchall = def.catchall as { def?: { type?: string } } | undefined;
    if (catchall && catchall.def?.type !== "never") return null;
    return new Set(Object.keys(def.shape as Record<string, unknown>));
  }
  if (def.type === "pipe") return objectKeys(def.in as ZodType);
  if (def.innerType) return objectKeys(def.innerType as ZodType);
  return null;
};

/** Body fields the schema does not declare; fields sent as undefined do not count. */
const unknownFields = (schema: ZodType, input: unknown): string[] => {
  if (!input || typeof input !== "object" || Array.isArray(input)) return [];
  const keys = objectKeys(schema);
  if (!keys) return [];
  return Object.entries(input).filter(([key, value]) => value !== undefined && !keys.has(key)).map(([key]) => key);
};

const uploadedFiles = (req: Request): Express.Multer.File[] => {
  const files = req.files ? (Array.isArray(req.files) ? req.files : Object.values(req.files).flat()) : [];
  return req.file ? [req.file, ...files] : files;
};

const discardUploads = async (req: Request) => {
  await Promise.allSettled(uploadedFiles(req).map((file) => file.path ? fs.promises.rm(file.path, { force: true }) : Promise.resolve()));
};

export const validate =
  (schemas: RequestSchemas): RequestHandler =>
  async (req, res, next) => {
    for (const part of PARTS) {
      const schema = schemas[part];
      if (!schema) continue;
      const input = part === "body" && req.body === undefined ? {} : req[part];
      const unknown = part === "body" && schemas.unknownBody !== "ignore" ? unknownFields(schema, input) : [];
      if (unknown.length) {
        await discardUploads(req);
        const fields = unknown.map((field) => ({ field, message: "Campo no permitido" }));
        return ErrorService.send(res, 400, `Campos no permitidos: ${unknown.join(", ")}`, "VALIDATION_ERROR", { fields });
      }
      const result = schema.safeParse(input);
      if (!result.success) {
        await discardUploads(req);
        const fields = result.error.issues.map((issue) => ({ field: issue.path.join("."), message: issue.message }));
        return ErrorService.send(res, 400, fields[0]?.message ?? "Datos inválidos", "VALIDATION_ERROR", { fields });
      }
      Object.defineProperty(req, part, { value: result.data, writable: true, configurable: true, enumerable: true });
    }
    next();
  };
