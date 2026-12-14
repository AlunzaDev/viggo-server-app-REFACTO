import type { ApiDocs } from "../../openapi/document";
import { ACCESS, defineRoute, idParams, jsonBody, jsonResponse as json } from "../../openapi/common";
import { z } from "../../openapi/zod";
import {
  CreateMobileTicketInputSchema,
  ExitMobileTicketInputSchema,
  PensionPassAccessInputSchema,
  MobileHistoryInputSchema,
  PensionPassAccessParamsInputSchema,
  TicketPaymentIntentParamsInputSchema,
} from "../../../domain/dtos/mobile/mobile-operation.dto";
import {
  IdempotencyHeadersSchema,
  PaginationQuerySchema,
  ProjectResponseSchema,
  MobileParkingAreaSchema,
  PensionResponse,
  PensionResponseSchema,
  MobilePensionPassResponse,
  MobilePensionPassSchema,
  PensionMovementSchema,
  MobilePaymentSchema,
  MobileTicketIntentSchema,
  MobileOperationSchema,
  MobileOperationResponse,
  OperativeTicketSchema,
  OperativePensionMoveSchema,
  StripePensionIntentSchema,
  StripePensionInputSchema,
  listResponse,
} from "../../openapi/payment-schemas";
import { PrecontractInputSchema, RenewPassInputSchema, ContractPassInputSchema } from "../pension/pension.openapi";

const tags = ["Aplicación móvil"];
const access = ACCESS.mobile;
const id = idParams("id");
const ticketPaymentIntent = z.strictObject({ paymentIntent: MobileTicketIntentSchema });
const operationTicket = z.strictObject({ operation: MobileOperationSchema, ticket: OperativeTicketSchema.optional() });
const confirmedPayment = operationTicket.extend({ payment: z.strictObject({ id: z.string(), status: z.string() }) });
const pensionAccessResponse = z.strictObject({
  operation: MobileOperationSchema, pensionMove: OperativePensionMoveSchema,
  pensionPass: z.strictObject({ id: z.string(), inParking: z.boolean() }),
});

export const mobileDocs: ApiDocs = (registry) => {
  registry.registerPath(defineRoute({
    method: "get",
    path: "/api/mobile/proyectos",
    tags: tags,
    summary: "Listar áreas de estacionamiento",
    access: access,
    responses: { 200: json(listResponse(MobileParkingAreaSchema), "Respuesta correcta") },
  }));
  registry.registerPath(defineRoute({
    method: "get",
    path: "/api/mobile/proyectos/{id}",
    tags: tags,
    summary: "Consultar proyecto",
    access: access,
    request: { params: id },
    errors: [404],
    responses: { 200: json(z.strictObject({ proyecto: ProjectResponseSchema }), "Respuesta correcta") },
  }));
  registry.registerPath(defineRoute({
    method: "get",
    path: "/api/mobile/pensiones/proyecto/{proyectoId}",
    tags: tags,
    summary: "Consultar pensiones de un proyecto",
    access: access,
    description: "Pensiones activas de un proyecto activo, sin pedir que el proyecto esté asignado. 404 si el proyecto no existe o está inactivo.",
    request: { params: idParams("proyectoId") },
    errors: [404],
    responses: { 200: json(listResponse(PensionResponseSchema), "Respuesta correcta") },
  }));
  registry.registerPath(defineRoute({
    method: "get",
    path: "/api/mobile/pensiones/{id}",
    tags: tags,
    summary: "Consultar pensión",
    access: access,
    description: "404 si la pensión o su proyecto no existen o están inactivos.",
    request: { params: id },
    errors: [404],
    responses: { 200: json(PensionResponse, "Respuesta correcta") },
  }));
  registry.registerPath(defineRoute({
    method: "post",
    path: "/api/mobile/tickets",
    tags: tags,
    summary: "Crear ticket",
    access: access,
    description: "200 en una repetición completada; 202 si se acepta el comando. PARKING_QR_MISMATCH indica un QR de otro estacionamiento.",
    request: { headers: IdempotencyHeadersSchema, ...jsonBody(CreateMobileTicketInputSchema) },
    errors: [409, 503],
    responses: { 200: json(MobileOperationResponse, "Repetición completada"), 202: json(MobileOperationResponse, "Operación aceptada") },
  }));
  registry.registerPath(defineRoute({
    method: "get",
    path: "/api/mobile/tickets/current",
    tags: tags,
    summary: "Consultar ticket activo",
    access: access,
    description: "204 sin cuerpo si no hay ticket.",
    responses: { 200: json(z.strictObject({ ticket: OperativeTicketSchema }), "Ticket"), 204: { description: "Sin ticket activo" } },
  }));
  registry.registerPath(defineRoute({
    method: "get",
    path: "/api/mobile/tickets/history",
    tags: tags,
    summary: "Consultar historial de tickets",
    access: access,
    description: "page y limit se normalizan; from y to son epoch en milisegundos.",
    request: { query: MobileHistoryInputSchema },
    responses: { 200: json(listResponse(OperativeTicketSchema), "Respuesta correcta") },
  }));
  registry.registerPath(defineRoute({
    method: "post",
    path: "/api/mobile/tickets/exit",
    tags: tags,
    summary: "Solicitar salida",
    access: access,
    description: "503 SERVICE_UNAVAILABLE puede contener details.operation y details.ticket. PARKING_QR_MISMATCH o PARKING_TICKET_MISMATCH para conflictos de estacionamiento.",
    request: { headers: IdempotencyHeadersSchema, ...jsonBody(ExitMobileTicketInputSchema) },
    errors: [404, 409, 503],
    responses: { 200: json(operationTicket, "Respuesta correcta") },
  }));
  registry.registerPath(defineRoute({
    method: "post",
    path: "/api/mobile/tickets/{ticketId}/payment-intent",
    tags: tags,
    summary: "Crear intención de pago de ticket",
    access: access,
    description: "200 al reutilizar una intención de pago; importe en unidades menores.",
    request: { params: TicketPaymentIntentParamsInputSchema, headers: IdempotencyHeadersSchema },
    errors: [404, 409, 503],
    responses: { 200: json(ticketPaymentIntent, "Intención existente"), 201: json(ticketPaymentIntent, "Intención creada") },
  }));
  registry.registerPath(defineRoute({
    method: "post",
    path: "/api/mobile/tickets/{ticketId}/confirm",
    tags: tags,
    summary: "Confirmar pago de ticket",
    access: access,
    description: "202 cuando OPERATIVO todavía no completa el comando; ticket puede estar ausente.",
    request: { params: idParams("ticketId"), ...jsonBody(z.object({ paymentIntentId: z.string() })) },
    errors: [404, 409],
    responses: { 200: json(confirmedPayment, "Pago aplicado"), 202: json(confirmedPayment, "Aplicación pendiente") },
  }));
  registry.registerPath(defineRoute({
    method: "get",
    path: "/api/mobile/operations/{operationId}",
    tags: tags,
    summary: "Consultar operación",
    access: access,
    request: { params: idParams("operationId") },
    errors: [404],
    responses: { 200: json(MobileOperationResponse, "Respuesta correcta") },
  }));
  registry.registerPath(defineRoute({
    method: "get",
    path: "/api/mobile/payments/history",
    tags: tags,
    summary: "Consultar historial de pagos",
    access: access,
    request: { query: MobileHistoryInputSchema },
    responses: { 200: json(listResponse(MobilePaymentSchema), "Respuesta correcta") },
  }));
  registry.registerPath(defineRoute({
    method: "get",
    path: "/api/mobile/payments/history/{paymentId}",
    tags: tags,
    summary: "Consultar pago",
    access: access,
    request: { params: idParams("paymentId") },
    errors: [404],
    responses: { 200: json(z.strictObject({ payment: MobilePaymentSchema }), "Respuesta correcta") },
  }));
  registry.registerPath(defineRoute({
    method: "get",
    path: "/api/mobile/pension-pass/me",
    tags: tags,
    summary: "Consultar mis pases",
    access: access,
    responses: { 200: json(listResponse(MobilePensionPassSchema), "Respuesta correcta") },
  }));
  registry.registerPath(defineRoute({
    method: "post",
    path: "/api/mobile/pension-pass/precontract",
    tags: tags,
    summary: "Precontratar pase",
    access: access,
    request: { headers: IdempotencyHeadersSchema, ...jsonBody(PrecontractInputSchema) },
    errors: [404, 409],
    responses: { 200: json(MobilePensionPassResponse, "Respuesta correcta") },
  }));
  registry.registerPath(defineRoute({
    method: "patch",
    path: "/api/mobile/pension-pass/{id}/renew",
    tags: tags,
    summary: "Renovar pase",
    access: access,
    request: { params: id, headers: IdempotencyHeadersSchema, ...jsonBody(RenewPassInputSchema) },
    errors: [404, 409],
    responses: { 200: json(MobilePensionPassResponse, "Respuesta correcta") },
  }));
  registry.registerPath(defineRoute({
    method: "patch",
    path: "/api/mobile/pension-pass/{id}/contract",
    tags: tags,
    summary: "Contratar pase",
    access: access,
    request: { params: id, headers: IdempotencyHeadersSchema, ...jsonBody(ContractPassInputSchema) },
    errors: [404, 409],
    responses: { 200: json(MobilePensionPassResponse, "Respuesta correcta") },
  }));
  registry.registerPath(defineRoute({
    method: "get",
    path: "/api/mobile/pension-pass/{id}",
    tags: tags,
    summary: "Consultar mi pase",
    access: access,
    request: { params: id },
    errors: [404],
    responses: { 200: json(MobilePensionPassResponse, "Respuesta correcta") },
  }));
  registry.registerPath(defineRoute({
    method: "post",
    path: "/api/mobile/pension-pass/{id}/access",
    tags: tags,
    summary: "Abrir barrera con pase",
    access: access,
    description: "409 PENSION_ACCESS_REJECTED y 503 PARKING_OFFLINE pueden contener details.operation. También se producen PENSION_PASS_NOT_VALID y PARKING_QR_MISMATCH.",
    request: { params: PensionPassAccessParamsInputSchema, headers: IdempotencyHeadersSchema, ...jsonBody(PensionPassAccessInputSchema) },
    errors: [404, 409, 503],
    responses: { 200: json(pensionAccessResponse, "Respuesta correcta") },
  }));
  registry.registerPath(defineRoute({
    method: "get",
    path: "/api/mobile/pension-pass/{id}/movements",
    tags: tags,
    summary: "Consultar movimientos de mi pase",
    access: access,
    request: { params: id, query: PaginationQuerySchema },
    errors: [404],
    responses: { 200: json(listResponse(PensionMovementSchema), "Respuesta correcta") },
  }));
  registry.registerPath(defineRoute({
    method: "post",
    path: "/api/mobile/stripe/payment-intents",
    tags: tags,
    summary: "Crear intención de pago de pensión",
    access: access,
    request: { headers: IdempotencyHeadersSchema, ...jsonBody(StripePensionInputSchema) },
    errors: [404, 409],
    responses: { 201: json(StripePensionIntentSchema, "Respuesta correcta") },
  }));
};
