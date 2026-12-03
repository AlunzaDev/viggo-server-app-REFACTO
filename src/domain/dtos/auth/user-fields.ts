import { isUserAppAccess, isUsuarioRol, normalizeUserApps, type UserAppAccess, type UsuarioRol } from "../../constants";
import { z } from "../shared/zod";

export const optionalText = (message: string) => z.preprocess(
  (value) => typeof value === "string" ? value.trim() : undefined,
  z.string().min(1, message).optional(),
);

export const optionalBoolean = z.preprocess(
  (value) => typeof value === "boolean" ? value : undefined,
  z.boolean().optional(),
);

export const role = z.custom<UsuarioRol>(isUsuarioRol, "'rol' no es válido");

export const allowedApps = z.custom<UserAppAccess[]>(
  (value) => Array.isArray(value) && value.every(isUserAppAccess),
  "'allowedApps' contiene aplicaciones no válidas",
).transform(normalizeUserApps);

const legacyNumber = z.custom<number>(
  (value) => typeof value === "number" && !Number.isNaN(value),
  "'nacimiento' debe ser numérico",
);

export const birthNumber = z.preprocess(
  (value) => value === undefined ? undefined : Number(value),
  legacyNumber.optional(),
);

export const coordinates = z.custom<unknown[]>(Array.isArray, "'coordinates' debe ser un arreglo")
  .transform((values) => values.map((value) => Number(value)))
  .refine((values) => !values.some(Number.isNaN), "'coordinates' debe contener solo números");
