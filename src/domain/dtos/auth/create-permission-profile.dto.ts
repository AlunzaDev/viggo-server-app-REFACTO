import { USER_APP_VALUES } from "../../constants";
import { getInvalidUserModulesForApp, isUserAppAccess, normalizeUserModulesForApp, type UserAppAccess } from "../../constants";
import { z, requiredText } from "../shared/zod";
import { optionalBoolean } from "./user-fields";

export const CreatePermissionProfileSchema = z.object({
  app: z.custom<UserAppAccess>(isUserAppAccess, "'app' no es una aplicación válida"),
  nombre: requiredText("'nombre' es requerido"),
  modules: z.custom<unknown[]>(Array.isArray, "'modules' debe ser un arreglo"),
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
  return { ...body, modules, descripcion: body.descripcion };
});

export type CreatePermissionProfileDto = z.infer<typeof CreatePermissionProfileSchema>;

export const CreatePermissionProfileInputSchema = z.object({
  app: z.enum(USER_APP_VALUES),
  nombre: z.string().trim().min(1),
  modules: z.array(z.string()).min(1),
  descripcion: z.string().optional(), estado: z.boolean().optional(),
}).refine((body) => CreatePermissionProfileSchema.safeParse(body).success, { message: "Datos inválidos" }).meta({ id: "CreatePermissionProfileInput" });
