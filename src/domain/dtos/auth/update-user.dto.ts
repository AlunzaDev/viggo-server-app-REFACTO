import { PASSWORD_POLICY_MESSAGE, PASSWORD_POLICY_REGEX } from "@alunzadev/viggo-contracts";
import { userHttpFields } from "./user-http-fields";
import { isUserAppAccess, normalizeUserParkings, type UserAppAccess } from "../../constants";
import type { UserAppPermission } from "../../entities/auth/user.entity";
import { expectedUpdatedAt, expectedUpdatedAtInput, z } from "../shared/zod";
import { allowedApps, birthNumber, coordinates, optionalBoolean, optionalText, role } from "./user-fields";

const permissions = z.custom<unknown[]>(Array.isArray, "'appPermissions' debe ser un arreglo")
  .transform((items, ctx) => {
    const permissions: UserAppPermission[] = [];
    const assignedApps = new Set<UserAppAccess>();
    for (const item of items) {
      const permission = item !== null && typeof item === "object" && !Array.isArray(item)
        ? item as Record<string, unknown> : {};
      const app = permission.app;
      const permissionProfileId = typeof permission.permissionProfileId === "string"
        ? permission.permissionProfileId.trim() : "";
      if (!isUserAppAccess(app) || !permissionProfileId) {
        ctx.addIssue({ code: "custom", message: "'appPermissions' contiene asignaciones no válidas" });
        return z.NEVER;
      }
      if (assignedApps.has(app)) {
        ctx.addIssue({ code: "custom", message: "'appPermissions' solo permite un perfil por aplicación" });
        return z.NEVER;
      }
      assignedApps.add(app);
      permissions.push({ app, permissionProfileId });
    }
    return permissions;
  });

export const UpdateUserSchema = z.object({
  appPermissions: permissions.optional(),
  nombre: optionalText("'nombre' no puede ir vacío"),
  apellido: optionalText("'apellido' no puede ir vacío"),
  correo: optionalText("'correo' no puede ir vacío").transform((value) => value?.toLowerCase()),
  telefono: optionalText("'telefono' no puede ir vacío"),
  password: z.preprocess((value) => typeof value === "string" ? value : undefined,
    z.string().regex(PASSWORD_POLICY_REGEX, PASSWORD_POLICY_MESSAGE).optional()),
  rol: role.optional(),
  allowedApps: allowedApps.optional(),
  coordinates: coordinates.optional(),
  nacimiento: birthNumber,
  img: z.string({ error: "'img' debe ser texto" }).trim().optional(),
  parkings: z.unknown().optional().transform((value) => value === undefined ? undefined : normalizeUserParkings(value)),
  google: optionalBoolean,
  expectedUpdatedAt,
}, { error: "Debes enviar al menos un campo para actualizar" }).refine((body) => !body.allowedApps || !body.appPermissions || body.appPermissions.every(
  (permission) => body.allowedApps?.includes(permission.app),
), {
  path: ["appPermissions"],
  message: "Cada asignación de permisos debe corresponder a una aplicación incluida en 'allowedApps'",
}).refine(({ expectedUpdatedAt: _expected, ...body }) => Object.values(body).some((value) => value !== undefined), {
  message: "Debes enviar al menos un campo para actualizar",
}).transform((body) => ({
  nombre: body.nombre, apellido: body.apellido, correo: body.correo, telefono: body.telefono,
  password: body.password, rol: body.rol, parkings: body.parkings, allowedApps: body.allowedApps,
  appPermissions: body.appPermissions, coordinates: body.coordinates, nacimiento: body.nacimiento,
  img: body.img, google: body.google, expectedUpdatedAt: body.expectedUpdatedAt,
}));

export type UpdateUserDto = z.infer<typeof UpdateUserSchema>;

export const UpdateUserInputSchema = z.object({ ...userHttpFields, clearImage: z.union([z.boolean(), z.string()]).optional(), expectedUpdatedAt: expectedUpdatedAtInput }).partial().refine((body) => UpdateUserSchema.safeParse({ ...body, ...((body.clearImage === true || (typeof body.clearImage === "string" && ["true", "1", "yes", "on"].includes(body.clearImage.trim().toLowerCase()))) ? { img: "" } : {}) }).success, { message: "Datos inválidos" }).meta({ id: "UpdateUserInput", minProperties: 1 });
