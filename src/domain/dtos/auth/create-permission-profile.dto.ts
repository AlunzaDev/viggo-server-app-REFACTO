import { PERMISSION_LEVELS, USER_APP_VALUES } from "../../constants";
import { getInvalidUserModulesForApp, isUserAppAccess, normalizeModuleLevels, normalizeUserModulesForApp, type UserAppAccess } from "../../constants";
import { getModuleLevelsError } from "../../policies/auth/permission-profile-policy";
import { z, requiredText } from "../shared/zod";
import { optionalBoolean } from "./user-fields";

export const CreatePermissionProfileSchema = z.object({
  app: z.custom<UserAppAccess>(isUserAppAccess, "'app' no es una aplicación válida"),
  nombre: requiredText("'nombre' es requerido"),
  modules: z.custom<unknown[]>(Array.isArray, "'modules' debe ser un arreglo"),
  levels: z.record(z.string(), z.unknown(), "'levels' debe ser un objeto").optional(),
  descripcion: z.unknown().optional().transform((value) => typeof value === "string" && value.trim() ? value.trim() : undefined),
  estado: optionalBoolean.transform((value) => value ?? true),
}, { error: "'app' no es una aplicación válida" }).transform((body, ctx) => {
  const invalidModules = getInvalidUserModulesForApp(body.modules, body.app);
  if (invalidModules.length > 0) {
    ctx.addIssue({ code: "custom", path: ["modules"], message: `Los siguientes módulos no pertenecen a ${body.app}: ${invalidModules.join(", ")}` });
    return z.NEVER;
  }
  const modules = normalizeUserModulesForApp(body.modules, body.app);
  if (modules.length === 0) {
    ctx.addIssue({ code: "custom", path: ["modules"], message: "'modules' debe incluir al menos un módulo válido para la aplicación seleccionada" });
    return z.NEVER;
  }
  const levelsError = body.levels && getModuleLevelsError(body.levels, modules);
  if (levelsError) {
    ctx.addIssue({ code: "custom", path: ["levels"], message: levelsError });
    return z.NEVER;
  }
  return { ...body, modules, levels: normalizeModuleLevels(modules, body.levels), descripcion: body.descripcion };
});

export type CreatePermissionProfileDto = z.infer<typeof CreatePermissionProfileSchema>;

export const CreatePermissionProfileInputSchema = z.object({
  app: z.enum(USER_APP_VALUES),
  nombre: z.string().trim().min(1),
  modules: z.array(z.string()).min(1),
  levels: z.record(z.string(), z.enum(PERMISSION_LEVELS)).optional(),
  descripcion: z.string().optional(), estado: z.boolean().optional(),
}).refine((body) => CreatePermissionProfileSchema.safeParse(body).success, { message: "Datos inválidos" }).meta({ id: "CreatePermissionProfileInput" });
