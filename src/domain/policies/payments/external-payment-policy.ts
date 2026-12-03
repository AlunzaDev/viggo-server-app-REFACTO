import { CustomError } from "../../errors/custom.error";
import type { ExternalIntent, ExternalOrder, ExternalQuote } from "../../external-payments/external-payment";

/**
 * Final provider answers to a confirmation (already paid, amount mismatch, unknown ticket,
 * rejected request): retrying cannot help, the order goes straight to review.
 */
export const isFinalConfirmationError = (error: unknown) =>
  error instanceof CustomError && (error.statusCode === 409 || error.code === "EXTERNAL_PROVIDER_REJECTED");

export const validText = (value: unknown): value is string => typeof value === "string" && !!value.trim() && value.length <= 256;

/** Why Viggo cannot charge a provider's quote (null: acceptable). Same rules for every provider. */
export const invalidQuoteReason = (quote: ExternalQuote | null | undefined): string | null => {
  if (!quote || !validText(quote.reference) || !validText(quote.ticket) || !validText(quote.parking?.id) || !validText(quote.parking?.name)) {
    return "Faltan la referencia, el ticket o el estacionamiento";
  }
  if (!Number.isSafeInteger(quote.amountMinor) || quote.amountMinor < 1000 || quote.amountMinor > 99_999_999) {
    return "El monto debe estar entre $10.00 y $999,999.99";
  }
  if (quote.currency !== "MXN") return "La moneda debe ser MXN";
  if (!Number.isSafeInteger(quote.expiresAt) || quote.expiresAt > 8.64e15) return "La vigencia no es una fecha valida";
  return null;
};

export function validateIntent(order: ExternalOrder, intent: ExternalIntent) {
  if (intent.orderId !== order.id || intent.userId !== order.userId || intent.amountMinor !== order.amountMinor ||
      intent.currency.toUpperCase() !== order.currency || (order.stripePaymentIntentId && order.stripePaymentIntentId !== intent.id)) {
    throw CustomError.conflict("El pago no corresponde a la orden", undefined, "EXTERNAL_PAYMENT_MISMATCH");
  }
}

export function assertOwner(order: ExternalOrder, userId: string) {
  if (order.userId !== userId) throw CustomError.notFound("Orden externa no encontrada");
}
