import type { ApiDocs } from "../../openapi/document";
import { ACCESS, defineRoute, idParams, jsonBody, jsonResponse as json } from "../../openapi/common";
import { z } from "../../openapi/zod";
import { PAYMENT_STATUSES, PAYMENT_TYPES } from "../../../domain/entities/payments/payment.entity";
import { IdempotencyHeadersSchema, PaginationQuerySchema, PaymentResponseSchema, StripePensionIntentSchema, StripePensionInputSchema, listResponse } from "../../openapi/payment-schemas";

const tags = ["Pagos"];
const access = { ...ACCESS.admin, modules: [["payments"]] };
const paymentQuery = PaginationQuerySchema.extend({
  type: z.enum(PAYMENT_TYPES).optional(), status: z.enum(PAYMENT_STATUSES).optional(), search: z.string().optional(),
});
const adminPaymentQuery = paymentQuery.extend({ projectId: z.string().uuid().optional() });
const stripeEvent = z.looseObject({
  type: z.string(), data: z.looseObject({ object: z.record(z.string(), z.unknown()) }),
}).meta({ description: "Evento original de Stripe. Se comprueba la firma sobre el cuerpo sin transformar." });

export const paymentDocs: ApiDocs = (registry) => {
  registry.registerPath(defineRoute({
    method: "get",
    path: "/api/payments",
    tags: tags,
    summary: "Consultar todos los pagos",
    access: access,
    request: { query: adminPaymentQuery },
    responses: { 200: json(listResponse(PaymentResponseSchema), "Respuesta correcta") },
  }));
  registry.registerPath(defineRoute({
    method: "get",
    path: "/api/payments/history",
    tags: tags,
    summary: "Consultar historial de pagos",
    access: access,
    request: { query: paymentQuery },
    responses: { 200: json(listResponse(PaymentResponseSchema), "Respuesta correcta") },
  }));
  registry.registerPath(defineRoute({
    method: "get",
    path: "/api/payments/history/{paymentId}",
    tags: tags,
    summary: "Consultar detalle de pago",
    access: access,
    request: { params: idParams("paymentId") },
    errors: [404],
    responses: { 200: json(z.strictObject({ payment: PaymentResponseSchema }), "Respuesta correcta") },
  }));
  registry.registerPath(defineRoute({
    method: "post",
    path: "/api/stripe/payment-intents",
    tags: tags,
    summary: "Crear intención de pago de pensión",
    access: access,
    request: { headers: IdempotencyHeadersSchema, ...jsonBody(StripePensionInputSchema) },
    errors: [404, 409],
    responses: { 201: json(StripePensionIntentSchema, "Respuesta correcta") },
  }));
  registry.registerPath(defineRoute({
    method: "post",
    path: "/api/stripe/webhook",
    tags: tags,
    summary: "Recibir evento de Stripe",
    access: ACCESS.stripeSignature,
    description: "Stripe-Signature autentica el webhook. Un evento ajeno al entorno puede reconocerse con ignored: true; un error de firma o procesamiento devuelve 400.",
    request: jsonBody(stripeEvent),
    errors: [400],
    responses: { 200: json(z.strictObject({ received: z.literal(true), ignored: z.literal(true).optional() }), "Respuesta correcta") },
  }));
};
