import { PAYMENT_STATUSES, PAYMENT_TYPES } from "../../domain/entities/payments/payment.entity";
import { MOBILE_OPERATION_STATUSES } from "../../domain/datasources/mobile/mobile-operation.datasource";
import { REMOTE_SUPPORT_PROVIDERS } from "../../domain/entities/parking/remote-support.entity";
import { z } from "./zod";

const text = z.string();
const number = z.number();
const optionalText = text.optional();
const optionalNumber = number.optional();
const pageFields = { total: number, page: number, limit: number, totalPages: number };
export const pageResponse = (key: string, schema: z.ZodType) => z.strictObject({
  ...pageFields, [key]: z.array(schema),
});
export const paginatedResponse = (key: string, schema: z.ZodType) => z.strictObject({
  ...pageFields, [key]: z.array(schema), items: z.array(schema), pagination: z.strictObject(pageFields),
});
export const listResponse = (schema: z.ZodType) => z.strictObject({ items: z.array(schema), total: number });
export const ListPageQuerySchema = z.object({
  page: z.number().int().min(1).max(500).optional().meta({ description: "Sin page ni limit se devuelve la lista completa" }),
  limit: z.number().int().min(1).max(100).optional(),
});
export const PaginationQuerySchema = z.object({
  page: z.number().int().min(1).max(500).optional(), limit: z.number().int().min(1).max(100).optional(),
  from: z.string().optional().meta({ description: "Epoch en milisegundos o fecha YYYY-MM-DD" }),
  to: z.string().optional().meta({ description: "Epoch en milisegundos o fecha YYYY-MM-DD" }),
});
export const IdempotencyHeadersSchema = z.object({
  "Idempotency-Key": z.string().regex(/^[A-Za-z0-9._:-]{16,128}$/),
});

const coordinates = z.union([z.array(number), z.array(z.array(number))]);
export const ProjectResponseSchema = z.strictObject({
  id: text, nombre: text, coordinates, ciudad: text, direccion: optionalText, identificador: text,
  codigoProyecto: optionalText, serverIp: optionalText, serverMac: optionalText, localApiBaseUrl: optionalText,
  paymentProvider: optionalText, externalParkingId: optionalText, paymentProviderId: optionalText,
  remoteSupport: z.strictObject({ provider: z.enum(REMOTE_SUPPORT_PROVIDERS), enabled: z.boolean(), baseUrl: optionalText, groupId: optionalText }).nullable(),
  img: optionalText, descripcion: optionalText, zonaHoraria: text, capacidad: number.nullable(), estado: z.boolean(), updatedAt: optionalNumber,
}).meta({ id: "ProjectResponse" });
export const MobileParkingAreaSchema = z.strictObject({
  id: text, uid: text, nombre: text, coordinates, ciudad: text, identificador: text, descripcion: text, img: text, estado: z.boolean(),
}).meta({ id: "MobileParkingArea" });
export const PensionResponseSchema = z.strictObject({
  id: text, proyecto: text, nombre: text,
  validez: z.array(z.strictObject({ weekDay: number, from: z.array(number), to: z.array(number) })),
  precio: number, descripcion: optionalText, estado: z.boolean(), updatedAt: optionalNumber,
}).meta({ id: "PensionResponse" });
export const PensionPassResponseSchema = z.strictObject({
  id: text, usuario: text.optional(), name: text, pension: text, idPass: text,
  vigent: z.boolean(), antiPassback: z.boolean(), inParking: z.boolean(),
  created: number, from: number, to: number, estado: z.boolean(), updatedAt: optionalNumber,
}).meta({ id: "PensionPassResponse" });
export const PensionMovementSchema = z.strictObject({
  uid: text, modulo: z.strictObject({ _id: text, nombre: text }), proyecto: text, pensionPass: text, tipo: text, fecha: number,
}).meta({ id: "PensionMovement" });
export const PensionResponse = z.strictObject({ pension: PensionResponseSchema });
export const PensionListResponse = z.strictObject({ pensiones: z.array(PensionResponseSchema) });
export const PensionPassResponse = z.strictObject({ pensionPass: PensionPassResponseSchema });
export const PensionPassListResponse = z.strictObject({ pensionPasses: z.array(PensionPassResponseSchema) });

const paymentFields = {
  id: text, type: z.enum(PAYMENT_TYPES), concept: text, amount: number, currency: text,
  status: z.enum(PAYMENT_STATUSES), paidAt: number,
  reference: z.strictObject({ type: z.enum(PAYMENT_TYPES), id: text }),
};
export const PaymentResponseSchema = z.strictObject({
  ...paymentFields, user: text, stripePaymentIntentId: optionalText, rawProviderStatus: optionalText,
  paymentMethod: z.strictObject({ brand: optionalText, last4: optionalText }).optional(),
  parking: z.strictObject({ id: optionalText, name: optionalText, city: optionalText }).optional(),
}).meta({ id: "PaymentResponse" });
export const MobilePaymentSchema = z.strictObject({
  ...paymentFields, reconciliationStatus: z.enum(["pending", "reconciled", "failed"]), appliedAt: optionalNumber, reconciledAt: optionalNumber,
  paymentMethod: z.strictObject({ brand: text, last4: text }).optional(),
  parking: z.strictObject({ id: text, name: text, city: text }).optional(),
}).meta({ id: "MobilePayment" });
export const StripePensionIntentSchema = z.strictObject({
  paymentIntent: text.nullable(), paymentIntentId: text, ephemeralKey: optionalText, customer: text,
  status: text, success: z.literal(true), mock: z.literal(true).optional(),
}).meta({ id: "StripePensionIntent" });
export const StripePensionInputSchema = z.object({
  pensionPassId: text, operation: z.enum(["contract", "renew"]), contractMonths: number.int().min(1).max(24).optional(),
}).meta({ id: "StripePensionInput" });
export const MobileTicketIntentSchema = z.strictObject({
  id: text, clientSecret: text.nullable(), amount: number, currency: text, status: text,
}).meta({ id: "MobileTicketIntent" });

export const OperativeTicketSchema = z.looseObject({
  uid: text.optional(), id: z.union([text, number]).optional(), proyecto: z.looseObject({ _id: optionalText }).optional(),
  monto: optionalNumber, pagado: z.boolean().optional(), horaSalida: optionalNumber,
}).meta({ id: "OperativeTicket", description: "Ticket devuelto sin transformación por OPERATIVO. Campos conocidos en las pruebas de integración; el proveedor puede enviar otros campos." });
export const OperativePensionMoveSchema = z.looseObject({
  uid: optionalText, tipo: optionalText, pensionPass: optionalText,
}).meta({ id: "OperativePensionMove", description: "Movimiento devuelto por OPERATIVO al abrir la barrera; no es el movimiento histórico normalizado." });
const operationResult = z.looseObject({
  ticket: OperativeTicketSchema.optional(), pensionMove: OperativePensionMoveSchema.optional(),
  amount: z.union([number, text]).optional(),
}).meta({ description: "Respuesta JSON de OPERATIVO, almacenada y entregada sin proyección." });
const operationPayload = z.union([
  z.strictObject({ moduleToken: text }),
  z.strictObject({ pensionPassId: text, moduleToken: text }),
  z.strictObject({ ticketId: text }),
  z.strictObject({ ticketId: text, providerReference: text, amount: number, currency: text, paidAt: number }),
]);
export const MobileOperationSchema = z.strictObject({
  operationId: text, idempotencyKey: text, type: text, installationId: text, proyectoId: text, userId: text,
  payload: operationPayload, result: operationResult.optional(), status: z.enum(MOBILE_OPERATION_STATUSES), error: text,
  attempts: number, maxAttempts: number, nextRetryAt: optionalNumber, claimedAt: optionalNumber, lastAttemptAt: optionalNumber,
  processingDeadlineAt: optionalNumber, completedAt: optionalNumber, expiresAt: optionalNumber, createdAt: number, updatedAt: number,
}).meta({ id: "MobileOperation" });
export const MobileOperationResponse = z.strictObject({ operation: MobileOperationSchema });
