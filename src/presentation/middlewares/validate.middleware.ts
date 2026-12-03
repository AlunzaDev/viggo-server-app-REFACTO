import fs from "node:fs";
import type { Request, RequestHandler } from "express";
import type { ZodType } from "zod";
import { ErrorService } from "../helpers/error.service";

type RequestSchemas = { params?: ZodType; query?: ZodType; body?: ZodType };

const PARTS = ["params", "query", "body"] as const;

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
