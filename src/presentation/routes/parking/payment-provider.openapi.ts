import type { ApiDocs } from "../../openapi/document";
import { ACCESS, ApiErrorSchema, defineRoute, idParams, jsonBody, jsonResponse as json, multipartBody } from "../../openapi/common";
import { z } from "../../openapi/zod";
import { listResponse } from "../../openapi/payment-schemas";
import {
  CreatePaymentProviderInputSchema,
  CreatePaymentProviderMultipartSchema,
  UpdatePaymentProviderInputSchema,
  UpdatePaymentProviderMultipartSchema,
  ProviderApiMappingSchema,
} from "../../../domain/dtos/parking/payment-provider.dto";
import { QUOTE_STATUSES } from "../../../domain/entities/parking/provider-api-mapping";

const tags = ["Proveedores de pago"];
const access = ACCESS.admin;
const writeAccess = { ...access, roles: ["ADMIN_ROLE", "SUPER_ROLE"] };
const superAccess = { ...access, roles: ["SUPER_ROLE"] };
const params = idParams("id");

const providerFields = {
  id: z.string(),
  nombre: z.string(),
  logo: z.string(),
  adapter: z.string(),
  baseUrl: z.string(),
  hasCredential: z.boolean(),
  active: z.boolean(),
  timeoutMs: z.number(),
  authHeader: z.string(),
  verifiedAt: z.string().nullable(),
  updatedAt: z.number().int().optional(),
};
const storedMapping = z.union([
  z.record(z.string(), z.unknown()),
  z.array(z.unknown()),
  z.null(),
]).meta({ description: "Mapeo almacenado sin validación estructural en integraciones viggo y standard." });
export const PaymentProviderResponseSchema = z.union([
  z.strictObject({ ...providerFields, integration: z.literal("adapter"), apiMapping: ProviderApiMappingSchema.nullable() }),
  z.strictObject({ ...providerFields, integration: z.enum(["viggo", "standard"]), apiMapping: storedMapping }),
]).meta({ id: "PaymentProviderResponse" });
const providerResponse = z.strictObject({ proveedor: PaymentProviderResponseSchema });
const providersResponse = listResponse(PaymentProviderResponseSchema);

export const ProviderConnectionInputSchema = z.object({
  qr: z.string().trim().min(1).max(4096).optional()
    .meta({ description: "QR de un ticket de prueba. Obligatorio si el proveedor no permite consultar el estado del estacionamiento (todos menos SeguriPass)." }),
  parkingId: z.string().trim().min(1).max(256),
}).meta({ id: "ProviderConnectionInput" });
const quote = z.strictObject({
  reference: z.string(),
  ticket: z.string(),
  parking: z.strictObject({ id: z.string(), name: z.string() }),
  amountMinor: z.number().int().min(1000).max(99_999_999),
  currency: z.literal("MXN"),
  expiresAt: z.string().meta({ format: "date-time" }),
  status: z.enum(QUOTE_STATUSES),
});
const facility = z.strictObject({
  name: z.string(),
  timezone: z.string(),
  currency: z.string(),
  status: z.enum(["online", "degraded", "maintenance"]),
  serverTime: z.string().meta({ format: "date-time" }),
});
export const ProviderConnectionResponseSchema = z.union([
  z.strictObject({ ok: z.literal(true), quote: quote.optional(), facility: facility.optional(), warnings: z.array(z.string()), durationMs: z.number() }),
  z.strictObject({ ok: z.literal(false), error: z.string(), code: z.string().optional(), durationMs: z.number() }),
]).meta({ id: "ProviderConnectionResponse" });
const providerUpdateConflict = z.strictObject({
  ...ApiErrorSchema.shape,
  code: z.enum(["CONFLICT", "PROVIDER_NOT_VERIFIED", "CONCURRENT_UPDATE"]),
  statusCode: z.literal(409),
});
const providerTestUnavailable = z.strictObject({
  ...ApiErrorSchema.shape,
  code: z.literal("PROVIDER_TEST_UNAVAILABLE"),
  statusCode: z.literal(503),
});
const providerTestLimited = z.strictObject({
  ...ApiErrorSchema.shape,
  code: z.literal("TOO_MANY_REQUESTS"),
  statusCode: z.literal(429),
});

export const paymentProviderDocs: ApiDocs = (registry) => {
  registry.registerPath(defineRoute({
    method: "get",
    path: "/api/payment-providers",
    tags,
    summary: "Listar proveedores de pago",
    access,
    responses: { 200: json(providersResponse, "Proveedores") },
  }));
  registry.registerPath(defineRoute({
    method: "post",
    path: "/api/payment-providers",
    tags,
    summary: "Crear proveedor de pago",
    description: "Admite JSON y multipart con logo. Un proveedor externo se crea inactivo hasta probar su conexión y activarlo.",
    access: writeAccess,
    request: multipartBody(CreatePaymentProviderInputSchema, CreatePaymentProviderMultipartSchema),
    responses: { 201: json(providerResponse, "Proveedor creado") },
  }));
  registry.registerPath(defineRoute({
    method: "patch",
    path: "/api/payment-providers/{id}",
    tags,
    summary: "Actualizar proveedor de pago",
    description: "Cambiar la conexión invalida su verificación. Una credencial vacía no borra la almacenada; apiMapping null elimina el mapeo.",
    access: writeAccess,
    request: { params, ...multipartBody(UpdatePaymentProviderInputSchema, UpdatePaymentProviderMultipartSchema) },
    errors: [404],
    responses: {
      200: json(providerResponse, "Proveedor actualizado"),
      409: json(providerUpdateConflict, "Conflicto, proveedor sin verificar o editado por alguien más"),
    },
  }));
  registry.registerPath(defineRoute({
    method: "post",
    path: "/api/payment-providers/{id}/test",
    tags,
    summary: "Probar conexión del proveedor",
    description: "Consulta el estado del estacionamiento si el proveedor lo permite y, si se manda qr, cotiza un ticket de prueba; no crea una orden ni cobra. Un fallo del proveedor se devuelve con HTTP 200 y ok: false.",
    access: writeAccess,
    request: { params, ...jsonBody(ProviderConnectionInputSchema) },
    errors: [404],
    responses: {
      200: json(ProviderConnectionResponseSchema, "Resultado de la prueba"),
      429: {
        ...json(providerTestLimited, "Máximo de 20 pruebas por minuto por ruta y cliente"),
        headers: { "Retry-After": { description: "Segundos hasta volver a intentar", schema: { type: "integer" } } },
      },
      503: json(providerTestUnavailable, "Prueba de conexión no disponible"),
    },
  }));
  registry.registerPath(defineRoute({
    method: "delete",
    path: "/api/payment-providers/{id}",
    tags,
    summary: "Eliminar proveedor de pago",
    access: superAccess,
    request: { params },
    errors: [404, 409],
    responses: { 200: json(providerResponse, "Proveedor eliminado") },
  }));
};
