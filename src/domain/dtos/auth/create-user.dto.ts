import { PASSWORD_POLICY_MESSAGE, PASSWORD_POLICY_REGEX } from "@alunzadev/viggo-contracts";
import { userHttpFields } from "./user-http-fields";
import { AUTH_ROLES, isUserAppAccess, normalizeUserParkings, type UserAppAccess } from "../../constants";
import type { UserAppPermission } from "../../entities/auth/user.entity";
import { z, requiredText } from "../shared/zod";
import { allowedApps, birthNumber, coordinates, optionalBoolean, role } from "./user-fields";

const normalizeAppPermissions = (value: unknown): UserAppPermission[] => {
  if (!Array.isArray(value)) {
    return [];
  }

  const permissionsByApp = new Map<UserAppAccess, UserAppPermission>();

  for (const item of value) {
    if (typeof item !== "object" || item === null || Array.isArray(item)) {
      continue;
    }

    const permission = item as Record<string, unknown>;

    const app = permission.app;

    const permissionProfileId =
      typeof permission.permissionProfileId === "string"
        ? permission.permissionProfileId.trim()
        : "";

    if (!isUserAppAccess(app) || !permissionProfileId) {
      continue;
    }

    permissionsByApp.set(app, {
      app,
      permissionProfileId,
    });
  }

  return Array.from(permissionsByApp.values());
};

const permissions = z.custom<unknown[]>(Array.isArray, "'appPermissions' debe ser un arreglo")
  .transform((items, ctx) => {
    const normalized = normalizeAppPermissions(items);
    if (normalized.length !== items.length) {
      ctx.addIssue({ code: "custom", message: "'appPermissions' contiene asignaciones no válidas" });
      return z.NEVER;
    }
    return normalized;
  });

export const CreateUserSchema = z.object({
  nombre: requiredText("'nombre' es requerido"),
  apellido: requiredText("'apellido' es requerido"),
  correo: requiredText("'correo' es requerido").toLowerCase(),
  telefono: requiredText("'telefono' es requerido"),
  password: z.string({ error: "'password' es requerido" })
    .min(1, "'password' es requerido")
    .regex(PASSWORD_POLICY_REGEX, PASSWORD_POLICY_MESSAGE),
  rol: role.default(AUTH_ROLES.CLIENT),
  coordinates: z.preprocess((value) => Array.isArray(value) ? value : undefined, coordinates.optional()),
  nacimiento: z.preprocess((value) => typeof value === "number" || value ? value : undefined, birthNumber),
  allowedApps: allowedApps.default([]),
  appPermissions: permissions.default([]),
  parkings: z.unknown().optional().transform(normalizeUserParkings),
  img: z.unknown().optional().transform((value) => typeof value === "string" && value.trim() ? value.trim() : undefined),
  estado: optionalBoolean.transform((value) => value ?? true),
  google: optionalBoolean.transform((value) => value ?? false),
  emailValidated: optionalBoolean.transform((value) => value ?? false),
}, { error: "'nombre' es requerido" }).refine((body) => body.appPermissions.every((permission) => body.allowedApps.includes(permission.app)), {
  path: ["appPermissions"],
  message: "Cada asignación de permisos debe corresponder a una aplicación incluida en 'allowedApps'",
}).transform((body) => ({ ...body, coordinates: body.coordinates, nacimiento: body.nacimiento, img: body.img }));

export type CreateUserDto = z.infer<typeof CreateUserSchema>;

export const CreateUserInputSchema = z.object({ ...userHttpFields, estado: z.boolean().optional(), emailValidated: z.boolean().optional() }).refine((body) => CreateUserSchema.safeParse(body).success, { message: "Datos inválidos" }).meta({ id: "CreateUserInput" });
