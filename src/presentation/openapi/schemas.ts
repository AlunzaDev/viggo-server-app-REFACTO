import {
  AUTH_ROLE_VALUES,
  USER_APP_VALUES,
  AVAILABLE_USER_MODULES,
  PERMISSION_LEVELS,
} from "../../domain/constants";
import { z } from "./zod";

export const UserAppSchema = z.enum(USER_APP_VALUES).meta({ id: "UserApp" });
export const UserRoleSchema = z.enum(AUTH_ROLE_VALUES).meta({ id: "UserRole" });
export const UserModuleSchema = z
  .enum(AVAILABLE_USER_MODULES)
  .meta({ id: "UserModule" });
export const PermissionLevelSchema = z
  .enum(PERMISSION_LEVELS)
  .meta({ id: "PermissionLevel" });
export const ModuleLevelsSchema = z
  .partialRecord(UserModuleSchema, PermissionLevelSchema)
  .meta({ id: "ModuleLevels" });
export const PublicUserSchema = z
  .strictObject({
    id: z.string(),
    nombre: z.string(),
    apellido: z.string(),
    correo: z.string(),
    telefono: z.string(),
    coordinates: z.array(z.number()).optional(),
    emailValidated: z.boolean(),
    rol: UserRoleSchema,
    parkings: z.array(z.string()),
    nacimiento: z.number().optional(),
    img: z.string().optional(),
    estado: z.boolean(),
    google: z.boolean(),
    allowedApps: z.array(UserAppSchema),
    appPermissions: z.array(
      z.strictObject({ app: UserAppSchema, permissionProfileId: z.string() }),
    ),
    updatedAt: z.number().int().optional(),
  })
  .meta({ id: "PublicUser" });
export const SessionUserSchema = z
  .strictObject({
    ...PublicUserSchema.shape,
    permissionProfileId: z.string().optional(),
    modules: z.array(UserModuleSchema),
    moduleLevels: ModuleLevelsSchema,
  })
  .meta({ id: "SessionUser" });
export const SessionSchema = z
  .strictObject({ token: z.string(), usuario: SessionUserSchema })
  .meta({ id: "Session" });
export const MessageSchema = z
  .strictObject({ message: z.string() })
  .meta({ id: "MessageResponse" });
export const PermissionProfileSchema = z
  .strictObject({
    id: z.string(),
    app: UserAppSchema,
    nombre: z.string(),
    descripcion: z.string().optional(),
    modules: z.array(UserModuleSchema),
    levels: ModuleLevelsSchema,
    estado: z.boolean(),
    updatedAt: z.number().int().optional(),
  })
  .meta({ id: "PermissionProfile" });
