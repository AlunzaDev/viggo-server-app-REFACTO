import { PERMISSION_LEVELS, getInvalidUserModules, normalizeUserModules, type ModuleLevels } from "../../constants";
import { getModuleLevelsError } from "../../policies/auth/permission-profile-policy";
import { expectedUpdatedAt, expectedUpdatedAtInput, z } from "../shared/zod";
import { optionalBoolean, optionalText } from "./user-fields";

export const UpdatePermissionProfileSchema = z.object({
  app: z.undefined({ error: "'app' no puede modificarse después de crear el perfil" }).optional(),
  nombre: optionalText("'nombre' no puede ir vacío"),
  modules: z.custom<unknown[]>(Array.isArray, "'modules' debe ser un arreglo")
    .transform((items, ctx) => {
      const invalidModules = getInvalidUserModules(items);
      if (invalidModules.length > 0) {
        ctx.addIssue({ code: "custom", message: `Módulos inválidos: ${invalidModules.join(", ")}` });
        return z.NEVER;
      }
      return normalizeUserModules(items);
    })
    .refine((items) => items.length > 0, "'modules' debe incluir al menos un módulo válido").optional(),
  levels: z.record(z.string(), z.unknown(), "'levels' debe ser un objeto").optional(),
  descripcion: z.unknown().optional().transform((value) => typeof value === "string" ? value.trim() : undefined),
  estado: optionalBoolean,
  expectedUpdatedAt,
}, { error: "Debes enviar al menos un campo para actualizar" }).refine(({ expectedUpdatedAt: _expected, ...body }) => Object.values(body).some((value) => value !== undefined), {
  message: "Debes enviar al menos un campo para actualizar",
}).transform(({ nombre, modules, levels, descripcion, estado, expectedUpdatedAt: expected }, ctx) => {
  // Without `modules` the service checks the keys against the profile's current modules.
  const levelsError = levels && getModuleLevelsError(levels, modules);
  if (levelsError) {
    ctx.addIssue({ code: "custom", path: ["levels"], message: levelsError });
    return z.NEVER;
  }
  return { nombre, modules, levels: levels as ModuleLevels | undefined, descripcion, estado, expectedUpdatedAt: expected };
});

export type UpdatePermissionProfileDto = z.infer<typeof UpdatePermissionProfileSchema>;

export const UpdatePermissionProfileInputSchema = z.looseObject({
  nombre: z.string().trim().min(1).optional(),
  modules: z.array(z.string()).min(1).optional(),
  levels: z.record(z.string(), z.enum(PERMISSION_LEVELS)).optional(),
  descripcion: z.string().optional(), estado: z.boolean().optional(),
  expectedUpdatedAt: expectedUpdatedAtInput,
}).refine((body) => UpdatePermissionProfileSchema.safeParse(body).success, { message: "Datos inválidos" }).meta({ id: "UpdatePermissionProfileInput", minProperties: 1, not: { required: ["app"] } });
