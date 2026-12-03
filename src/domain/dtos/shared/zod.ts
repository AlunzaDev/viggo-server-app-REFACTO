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
