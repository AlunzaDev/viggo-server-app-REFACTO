import type { ApiDocs } from "../../openapi/document";
import { ACCESS, ApiErrorSchema, defineRoute, idParams, jsonBody, jsonResponse as json } from "../../openapi/common";
import { z } from "../../openapi/zod";
import { PaginationQuerySchema, listResponse } from "../../openapi/payment-schemas";
import {
  ExternalOrderSchema,
  ExternalOrderAdminSchema,
  ExternalOrderStatusSchema,
  ExternalOrderEventSchema,
  ExternalPaymentIntentSchema,
  ExternalRefundSchema,
  ExternalProviderCheckSchema,
} from "../../openapi/external-payment-schemas";

const tags = ["Pagos externos"];
const adminAccess = { ...ACCESS.admin, roles: ["SUPER_ROLE"], modules: [["payments"]] };
const id = idParams("id");
const orderQuery = PaginationQuerySchema.extend({
  id: z.string().uuid().optional(), status: ExternalOrderStatusSchema.optional(), provider: z.string().regex(/^[a-z0-9_-]{1,64}$/).optional(), userId: z.string().optional(), projectId: z.string().uuid().optional(),
});
const reason = z.object({ reason: z.string().trim().min(10).max(256) });
const quoteInput = z.object({ projectId: z.string(), qr: z.string().min(1).max(4096) }).meta({ id: "ExternalQuoteInput" });
const ticketAlreadyPaidError = ApiErrorSchema.extend({
  code: z.literal("TICKET_ALREADY_PAID"),
  details: z.strictObject({ maxExitAt: z.number() }),
});

export const externalPaymentDocs: ApiDocs = (registry) => {
  registry.registerPath(defineRoute({
    method: "post",
    path: "/api/external-payments/orders",
    tags: tags,
    summary: "Cotizar ticket externo",
    access: ACCESS.mobile,
    description: "El estacionamiento determina el proveedor. El monto viene del proveedor, en unidades menores de MXN. EXTERNAL_ORDER_TAKEN e INVALID_EXTERNAL_QUOTE son códigos específicos. TICKET_ALREADY_PAID incluye details.maxExitAt en milisegundos cuando el proveedor informa la hora máxima de salida.",
    request: jsonBody(quoteInput),
    errors: [404, 409, 502, 503],
    responses: { 201: json(ExternalOrderSchema, "Respuesta correcta"),
      409: json(z.union([ticketAlreadyPaidError, ApiErrorSchema]), "Conflicto; TICKET_ALREADY_PAID puede incluir maxExitAt") },
  }));
  registry.registerPath(defineRoute({
    method: "get",
    path: "/api/external-payments/orders/{id}",
    tags: tags,
    summary: "Consultar orden propia",
    access: ACCESS.mobile,
    request: { params: id },
    errors: [404],
    responses: { 200: json(ExternalOrderSchema, "Respuesta correcta") },
  }));
  registry.registerPath(defineRoute({
    method: "post",
    path: "/api/external-payments/orders/{id}/payment-intent",
    tags: tags,
    summary: "Crear o recuperar intención de pago",
    access: ACCESS.mobile,
    description: "Idempotencia por ID de orden; no requiere Idempotency-Key. paymentIntent contiene el secreto de cliente de Stripe, que puede ser null.",
    request: { params: id },
    errors: [404, 409, 502, 503],
    responses: { 201: json(ExternalPaymentIntentSchema, "Respuesta correcta") },
  }));
  registry.registerPath(defineRoute({
    method: "get",
    path: "/api/admin/external-payments/orders",
    tags: tags,
    summary: "Listar órdenes externas",
    access: adminAccess,
    request: { query: orderQuery },
    responses: { 200: json(listResponse(ExternalOrderAdminSchema), "Respuesta correcta") },
  }));
  registry.registerPath(defineRoute({
    method: "get",
    path: "/api/admin/external-payments/orders/{id}/events",
    tags: tags,
    summary: "Consultar eventos de una orden",
    access: adminAccess,
    request: { params: id, query: PaginationQuerySchema },
    errors: [404],
    responses: { 200: json(listResponse(ExternalOrderEventSchema), "Respuesta correcta") },
  }));
  registry.registerPath(defineRoute({
    method: "post",
    path: "/api/admin/external-payments/orders/{id}/retry-confirmation",
    tags: tags,
    summary: "Reintentar confirmación de orden",
    access: adminAccess,
    request: { params: id, ...jsonBody(reason) },
    errors: [404, 409, 502, 503],
    responses: { 202: json(z.strictObject({ orderId: z.string(), queued: z.literal(true) }), "Respuesta correcta") },
  }));
  registry.registerPath(defineRoute({
    method: "post",
    path: "/api/admin/external-payments/orders/{id}/refund",
    tags: tags,
    summary: "Reembolsar orden externa",
    access: { ...adminAccess, level: "full" as const },
    description: "Si el proveedor ya aplicó el pago se devuelve EXTERNAL_PROVIDER_APPLIED. Si falla Stripe se devuelve EXTERNAL_REFUND_FAILED.",
    request: { params: id, ...jsonBody(reason) },
    errors: [404, 409, 502, 503],
    responses: { 200: json(ExternalRefundSchema, "Respuesta correcta") },
  }));
  registry.registerPath(defineRoute({
    method: "post",
    path: "/api/admin/external-payments/orders/{id}/check-provider",
    tags: tags,
    summary: "Comprobar confirmación del proveedor",
    access: adminAccess,
    request: { params: id },
    errors: [404, 409, 502, 503],
    responses: { 200: json(ExternalProviderCheckSchema, "Respuesta correcta") },
  }));
};
