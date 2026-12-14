import { z } from "zod";
import { isUuid } from "../../helpers/uuid";

z.config(z.locales.es());

export { z };

export const requiredText = (message: string) => z.string({ error: message }).trim().min(1, message);

const BOOLISH: Record<string, boolean> = { true: true, "1": true, false: false, "0": false };
export const boolish = (message: string) => z.preprocess(
  (value) => typeof value === "string" ? (BOOLISH[value.trim().toLowerCase()] ?? value) : value === 1 ? true : value === 0 ? false : value,
  z.boolean({ error: message }),
);

export const uuid = (message: string) => z.string({ error: message }).trim().refine(isUuid, message);

export const parseWith = <T extends z.ZodType>(schema: T, body: unknown): [string?, z.output<T>?] => {
  const result = schema.safeParse(body);
  return result.success ? [undefined, result.data] : [result.error.issues[0]?.message ?? "Datos inválidos"];
};

const EXPECTED_UPDATED_AT_ERROR = "'expectedUpdatedAt' debe ser el updatedAt leído, en milisegundos";

/** `updatedAt` (epoch ms) the client read before editing; a different stored value means someone else saved first. */
export const expectedUpdatedAt = z.preprocess(
  (value) => value === "" || value === null ? undefined : typeof value === "string" ? Number(value) : value,
  z.number({ error: EXPECTED_UPDATED_AT_ERROR }).int(EXPECTED_UPDATED_AT_ERROR).positive(EXPECTED_UPDATED_AT_ERROR).optional(),
);

/** Same field for the OpenAPI input schemas (JSON and multipart). */
export const expectedUpdatedAtInput = z.union([z.number().int().positive(), z.string().regex(/^\d+$/)]).optional()
  .meta({ description: "updatedAt leído antes de editar (ms). Si el registro cambió desde entonces responde 409 CONCURRENT_UPDATE" });
