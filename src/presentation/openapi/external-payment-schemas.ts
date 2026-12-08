import { z } from "./zod";

export const ExternalOrderStatusSchema = z.enum(["quoted", "payment_pending", "paid", "confirmed", "confirmation_failed", "expired", "refunded"]);
const orderFields = {
  id: z.string(), provider: z.string(), proyectoId: z.string().nullable(), ticket: z.string(),
  amountMinor: z.number().int(), currency: z.string(), expiresAt: z.number(), maxExitAt: z.number().nullable(), status: ExternalOrderStatusSchema,
};
export const ExternalOrderSchema = z.strictObject({
  ...orderFields, parking: z.strictObject({ id: z.string(), name: z.string() }),
}).meta({ id: "ExternalOrder" });
export const ExternalOrderAdminSchema = z.strictObject({
  ...orderFields, reference: z.string(), userId: z.string(), parkingId: z.string(), parkingName: z.string(),
  stripePaymentIntentId: z.string().nullable(), intentStartedAt: z.number().nullable(), paidAt: z.number().nullable(), attempts: z.number().int(),
  confirmationReference: z.string(), lastError: z.string(), nextRetryAt: z.number(), leaseUntil: z.number().nullable(), createdAt: z.number(),
}).meta({ id: "ExternalOrderAdmin" });
export const ExternalOrderEventSchema = z.strictObject({
  id: z.string(), kind: z.string(), detail: z.string(), createdAt: z.number(),
}).meta({ id: "ExternalOrderEvent" });
export const ExternalPaymentIntentSchema = z.strictObject({
  orderId: z.string(), paymentIntentId: z.string(), paymentIntent: z.string().nullable(), status: z.string(),
}).meta({ id: "ExternalPaymentIntent" });
export const ExternalRefundSchema = z.strictObject({
  orderId: z.string(), refundId: z.string(), status: z.string(),
}).meta({ id: "ExternalRefund" });
export const ExternalProviderCheckSchema = z.union([
  z.strictObject({ orderId: z.string(), state: z.literal("applied"), confirmationReference: z.string() }),
  z.strictObject({ orderId: z.string(), state: z.literal("not_applied") }),
  z.strictObject({ orderId: z.string(), state: z.literal("unsupported") }),
]).meta({ id: "ExternalProviderCheck" });
