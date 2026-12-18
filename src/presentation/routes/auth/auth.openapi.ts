import type { ApiDocs } from "../../openapi/document";
import {
  ACCESS,
  ApiErrorSchema,
  defineRoute,
  jsonBody,
  jsonResponse as json,
  htmlResponse,
  multipartBody,
  idParams,
} from "../../openapi/common";
import {
  MessageSchema,
  PublicUserSchema,
  SessionSchema,
  PermissionProfileSchema,
  UserAppSchema,
} from "../../openapi/schemas";
import { z } from "../../openapi/zod";
import { ListPageQuerySchema, listResponse } from "../../openapi/payment-schemas";
import { RegisterUserInputSchema } from "../../../domain/dtos/auth/register-user.dto";
import { LoginEmailInputSchema } from "../../../domain/dtos/auth/login-email.dto";
import { LoginPhoneInputSchema } from "../../../domain/dtos/auth/login-phone.dto";
import { ForgotPasswordSchema } from "../../../domain/dtos/auth/forgot-password.dto";
import { ResetPasswordInputSchema } from "../../../domain/dtos/auth/reset-password.dto";
import { ResendValidationEmailSchema } from "../../../domain/dtos/auth/resend-validation-email.dto";
import { CreateUserInputSchema } from "../../../domain/dtos/auth/create-user.dto";
import { UpdateUserInputSchema } from "../../../domain/dtos/auth/update-user.dto";
import { CreatePermissionProfileInputSchema } from "../../../domain/dtos/auth/create-permission-profile.dto";
import { UpdatePermissionProfileInputSchema } from "../../../domain/dtos/auth/update-permission-profile.dto";

export const authDocs: ApiDocs = (registry) => {
  const tag = ["Autenticación"];
  registry.registerPath(
    defineRoute({
      method: "post",
      path: "/api/auth/register-user",
      tags: tag,
      summary: "Registrar cuenta",
      access: ACCESS.public,
      request: jsonBody(RegisterUserInputSchema),
      errors: [409, 429],
      responses: {
        201: json(
          z.strictObject({ message: z.string(), usuario: PublicUserSchema }),
          "Cuenta creada",
        ),
      },
    }),
  );
  for (const [path, schema] of [
    ["login-correo", LoginEmailInputSchema],
    ["login-telefono", LoginPhoneInputSchema],
  ] as const) {
    registry.registerPath(
      defineRoute({
        method: "post",
        path: `/api/auth/${path}`,
        tags: tag,
        summary: "Iniciar sesión",
        description:
          "Los campos de identificación y contraseña se convierten a texto; el contrato muestra la entrada canónica.",
        access: ACCESS.public,
        request: jsonBody(schema),
        errors: [401, 403],
        responses: { 200: json(SessionSchema, "Sesión iniciada") },
      }),
    );
  }
  for (const [path, schema, summary] of [
    ["forgot-password", ForgotPasswordSchema, "Solicitar recuperación"],
    [
      "resend-validation-email",
      ResendValidationEmailSchema,
      "Reenviar enlace de validación",
    ],
  ] as const) {
    registry.registerPath(
      defineRoute({
        method: "post",
        path: `/api/auth/${path}`,
        tags: tag,
        summary,
        access: ACCESS.public,
        request: jsonBody(schema),
        errors: [429],
        responses: { 200: json(MessageSchema, "Solicitud recibida") },
      }),
    );
  }
  registry.registerPath(
    defineRoute({
      method: "get",
      path: "/api/auth/reset-password/{token}",
      tags: tag,
      summary: "Página de recuperación",
      access: ACCESS.public,
      request: { params: idParams("token") },
      responses: {
        200: htmlResponse("Formulario de recuperación"),
        400: {
          description:
            "Enlace inválido o expirado (HTML), o solicitud inválida (JSON)",
          content: {
            "text/html": { schema: z.string() },
            "application/json": { schema: ApiErrorSchema },
          },
        },
      },
    }),
  );
  registry.registerPath(
    defineRoute({
      method: "post",
      path: "/api/auth/reset-password",
      tags: tag,
      summary: "Cambiar contraseña",
      description:
        "Si se envía confirmPassword debe coincidir con newPassword.",
      access: ACCESS.public,
      request: jsonBody(ResetPasswordInputSchema),
      errors: [401, 429],
      responses: { 200: json(MessageSchema, "Contraseña actualizada") },
    }),
  );
  registry.registerPath(
    defineRoute({
      method: "get",
      path: "/api/auth/validate-email/{token}",
      tags: tag,
      summary: "Validar correo",
      access: ACCESS.public,
      request: { params: idParams("token") },
      errors: [401],
      responses: { 200: htmlResponse("Correo validado") },
    }),
  );
  registry.registerPath(
    defineRoute({
      method: "get",
      path: "/api/auth/renew",
      tags: tag,
      summary: "Renovar sesión",
      access: ACCESS.session,
      responses: { 200: json(SessionSchema, "Sesión renovada") },
    }),
  );
};

const adminAccess = (module: string, superOnly = false) => ({
  ...ACCESS.admin,
  roles: superOnly ? ["SUPER_ROLE"] : ["ADMIN_ROLE", "SUPER_ROLE"],
  modules: [[module]],
});
const userResponse = z.strictObject({ usuario: PublicUserSchema });
const profileResponse = z.strictObject({ profile: PermissionProfileSchema });

const userMultipart = (schema: z.ZodObject, update = false) =>
  z.object({
    ...schema.shape,
    coordinates: z
      .string()
      .optional()
      .meta({ description: "Arreglo JSON de coordenadas" }),
    allowedApps: z
      .string()
      .optional()
      .meta({ description: "Arreglo JSON de aplicaciones" }),
    appPermissions: z
      .string()
      .optional()
      .meta({ description: "Arreglo JSON de asignaciones" }),
    parkings: z
      .string()
      .optional()
      .meta({ description: "Arreglo JSON de proyectos" }),
    nacimiento: z.string().optional(),
    google: z.string().optional(),
    ...(update
      ? { clearImage: z.string().optional() }
      : {
          emailValidated: z.string().optional(),
          estado: z
            .string()
            .optional()
            .meta({
              description:
                "El estado de creación por defecto es true; este campo no se convierte desde texto en multipart",
            }),
        }),
    image: z
      .string()
      .optional()
      .meta({ format: "binary", description: "Imagen de hasta 1.5 MB" }),
  });

export const userDocs: ApiDocs = (registry) => {
  const tags = ["Usuarios"];
  const access = adminAccess("users");
  const params = idParams("id");
  registry.registerPath(
    defineRoute({
      method: "post",
      path: "/api/usuarios",
      tags,
      summary: "Crear usuario",
      description:
        "Solo SUPER_ROLE puede asignar SUPER_ROLE. En multipart los arreglos se envían como texto JSON. El backend normaliza campos opcionales y valida las asignaciones de permisos.",
      access,
      request: multipartBody(
        CreateUserInputSchema,
        userMultipart(CreateUserInputSchema),
      ),
      errors: [400, 409, 413],
      responses: { 201: json(userResponse, "Usuario creado") },
    }),
  );
  registry.registerPath(
    defineRoute({
      method: "get",
      path: "/api/usuarios",
      tags,
      summary: "Listar usuarios",
      access,
      request: { query: ListPageQuerySchema },
      responses: {
        200: json(listResponse(PublicUserSchema), "Usuarios"),
      },
    }),
  );
  registry.registerPath(
    defineRoute({
      method: "get",
      path: "/api/usuarios/{id}",
      tags,
      summary: "Consultar usuario",
      access,
      request: { params },
      errors: [404],
      responses: { 200: json(userResponse, "Usuario") },
    }),
  );
  registry.registerPath(
    defineRoute({
      method: "patch",
      path: "/api/usuarios/{id}",
      tags,
      summary: "Actualizar usuario",
      description:
        "Solo SUPER_ROLE puede modificar una cuenta SUPER_ROLE o asignar ese rol.",
      access,
      request: {
        params,
        ...multipartBody(
          UpdateUserInputSchema,
          userMultipart(UpdateUserInputSchema, true),
        ),
      },
      errors: [400, 404, 409, 413],
      responses: { 200: json(userResponse, "Usuario actualizado") },
    }),
  );
  registry.registerPath(
    defineRoute({
      method: "patch",
      path: "/api/usuarios/{id}/status",
      tags,
      summary: "Actualizar estado",
      description: "Solo SUPER_ROLE puede modificar una cuenta SUPER_ROLE.",
      access: { ...access, level: "full" as const },
      request: { params, ...jsonBody(z.object({ estado: z.boolean() })) },
      errors: [404],
      responses: { 200: json(userResponse, "Estado actualizado") },
    }),
  );
  registry.registerPath(
    defineRoute({
      method: "delete",
      path: "/api/usuarios/{id}",
      tags,
      summary: "Eliminar usuario",
      access: adminAccess("users", true),
      request: { params },
      errors: [404, 409],
      responses: { 200: json(userResponse, "Usuario eliminado") },
    }),
  );
};

export const permissionProfileDocs: ApiDocs = (registry) => {
  const tags = ["Perfiles de permisos"];
  const access = adminAccess("permissionProfiles");
  const params = idParams("id");
  registry.registerPath(
    defineRoute({
      method: "post",
      path: "/api/permission-profiles",
      tags,
      summary: "Crear perfil",
      description:
        "Los módulos deben pertenecer a la aplicación indicada; se normalizan los alias y se eliminan duplicados.",
      access,
      request: jsonBody(CreatePermissionProfileInputSchema),
      errors: [409],
      responses: { 201: json(profileResponse, "Perfil creado") },
    }),
  );
  registry.registerPath(
    defineRoute({
      method: "get",
      path: "/api/permission-profiles",
      tags,
      summary: "Listar perfiles",
      access,
      request: { query: z.object({ app: UserAppSchema.optional() }) },
      responses: {
        200: json(
          listResponse(PermissionProfileSchema),
          "Perfiles",
        ),
      },
    }),
  );
  registry.registerPath(
    defineRoute({
      method: "get",
      path: "/api/permission-profiles/{id}",
      tags,
      summary: "Consultar perfil",
      access,
      request: { params },
      errors: [404],
      responses: { 200: json(profileResponse, "Perfil") },
    }),
  );
  registry.registerPath(
    defineRoute({
      method: "patch",
      path: "/api/permission-profiles/{id}",
      tags,
      summary: "Actualizar perfil",
      description:
        "Se requiere al menos un campo válido; app no se puede modificar. Los módulos deben pertenecer a la aplicación del perfil.",
      access,
      request: { params, ...jsonBody(UpdatePermissionProfileInputSchema) },
      errors: [404, 409],
      responses: { 200: json(profileResponse, "Perfil actualizado") },
    }),
  );
  registry.registerPath(
    defineRoute({
      method: "delete",
      path: "/api/permission-profiles/{id}",
      tags,
      summary: "Eliminar perfil",
      access: adminAccess("permissionProfiles", true),
      request: { params },
      errors: [400, 404, 409],
      responses: { 200: json(profileResponse, "Perfil eliminado") },
    }),
  );
};
