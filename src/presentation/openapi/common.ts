import type { ResponseConfig, RouteConfig } from "@asteasolutions/zod-to-openapi";
import type { RouteAccess } from "../routes/route-inventory";
import { z } from "./zod";
import { levelForMethod } from "../../domain/constants/user-modules";

export const securitySchemes = {
  bearerAuth: { type: "http", scheme: "bearer", bearerFormat: "JWT" },
  tokenHeader: { type: "apiKey", in: "header", name: "x-token" },
  installationToken: { type: "http", scheme: "bearer", description: "Token propio de la instalación" },
  linkToken: { type: "http", scheme: "bearer", description: "Token de vinculación del proyecto" },
  installationId: { type: "apiKey", in: "header", name: "X-Viggo-Installation-Id" },
  stripeSignature: { type: "apiKey", in: "header", name: "Stripe-Signature" },
} as const;

export const ApiErrorSchema = z.strictObject({
  ok: z.literal(false), message: z.string(), error: z.string().meta({ description: "Copia temporal de message" }),
  code: z.string(), statusCode: z.number().int(), details: z.record(z.string(), z.unknown()).nullable(),
}).meta({ id: "ApiError" });

export const ACCESS = {
  public: { auth: "public", apps: "any", roles: "any", modules: [] },
  session: { auth: "session", apps: "any", roles: "any", modules: [] },
  admin: { auth: "session", apps: ["ADMIN_WEB"], roles: "any", modules: [] },
  mobile: { auth: "session", apps: ["OPERATIVE_MOBILE"], roles: "any", modules: [] },
  installation: { auth: "installation", apps: "any", roles: "any", modules: [] },
  linkToken: { auth: "link-token", apps: "any", roles: "any", modules: [] },
  stripeSignature: { auth: "stripe-signature", apps: "any", roles: "any", modules: [] },
} satisfies Record<string, RouteAccess>;

const descriptions: Record<number, string> = {
  400: "Datos inválidos", 401: "Sin autorización", 403: "Acceso denegado", 404: "Recurso no encontrado",
  409: "Conflicto", 413: "Cuerpo demasiado grande", 429: "Límite de solicitudes excedido", 500: "Error inesperado",
  502: "Error del servicio externo", 503: "Servicio no disponible",
};
export const jsonBody = (schema: z.ZodType) => ({ body: { required: true, content: { "application/json": { schema } } } });
export const jsonResponse = (schema: z.ZodType, description: string): ResponseConfig => ({ description, content: { "application/json": { schema } } });
export const htmlResponse = (description: string): ResponseConfig => ({ description, content: { "text/html": { schema: z.string() } } });
export const idParams = (...names: string[]) => z.object(Object.fromEntries(names.map((name) => [name, z.string()])));
export const multipartBody = (schema: z.ZodObject, multipart: z.ZodObject) => ({ body: { required: true, content: {
  "application/json": { schema }, "multipart/form-data": { schema: multipart },
} } });

export const securityFor = (access: RouteAccess): NonNullable<RouteConfig["security"]> => access.auth === "session" ? [{ bearerAuth: [] }, { tokenHeader: [] }]
    : access.auth === "installation" ? [{ installationToken: [], installationId: [] }]
    : access.auth === "link-token" ? [{ linkToken: [], installationId: [] }]
    : access.auth === "stripe-signature" ? [{ stripeSignature: [] }] : [];

export type ApiRoute = Omit<RouteConfig, "security"> & { access: RouteAccess; errors?: number[] };
export const defineRoute = ({ access, errors = [], responses, ...route }: ApiRoute): RouteConfig => {
  const method = String(route.method).toUpperCase();
  const routeAccess: RouteAccess = access.modules.length && !access.level
    ? { ...access, level: levelForMethod(method) }
    : access;
  const codes = new Set([...errors, 500]);
  if (routeAccess.auth !== "public" && routeAccess.auth !== "stripe-signature") codes.add(401);
  if (routeAccess.auth === "session") codes.add(403);
  if (route.request?.body) codes.add(413);
  if (route.request?.body || route.request?.query || route.request?.params || routeAccess.auth === "installation" || routeAccess.auth === "link-token") codes.add(400);
  const accessNotes = [
    routeAccess.apps === "any" ? "" : `Aplicaciones permitidas: ${routeAccess.apps.join(", ")}.`,
    routeAccess.roles === "any" ? "" : `Roles permitidos: ${routeAccess.roles.join(", ")}.`,
    routeAccess.modules.length ? `Nivel requerido: ${routeAccess.level}.` : "",
    access.modules.length ? `Módulos: ${access.modules.map((group) => group.join(" o ")).join("; además, ")}. SUPER_ROLE omite la comprobación de módulos.` : "",
  ];
  return { ...route, description: [route.description, ...accessNotes].filter(Boolean).join("\n\n") || undefined, security: securityFor(routeAccess), "x-access": routeAccess, responses: {
    ...responses,
    ...Object.fromEntries([...codes].filter((code) => !(String(code) in responses)).map((code) => [String(code), jsonResponse(ApiErrorSchema, descriptions[code] ?? "Error")])),
  } };
};
