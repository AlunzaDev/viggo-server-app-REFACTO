import { CustomError } from "../../errors/custom.error";
import type { ExternalIntent, ExternalOrder, ExternalQuote } from "../../entities/external-payment/external-payment.entity";

export const CONFIRMATION_MAX_ATTEMPTS = 8;

/**
 * Final provider answers to a confirmation (already paid, amount mismatch, unknown ticket,
 * rejected request): retrying cannot help, the order goes straight to review.
 */
export const isFinalConfirmationError = (error: unknown) =>
  error instanceof CustomError && (error.statusCode === 409 || error.code === "EXTERNAL_PROVIDER_REJECTED");

export const confirmationMaxAttempts = (error: unknown, attempts: number) =>
  isFinalConfirmationError(error) ? attempts : CONFIRMATION_MAX_ATTEMPTS;

/** Why a confirmation failed, kept for review: the provider's code and our message, never its raw body. */
export type ConfirmationFailure = { code: string; message: string; final: boolean };

export const confirmationFailure = (error: unknown): ConfirmationFailure =>
  error instanceof CustomError
    ? { code: error.code, message: error.message, final: isFinalConfirmationError(error) }
    : { code: "INVALID_EXTERNAL_CONFIRMATION", message: "Respuesta de confirmacion invalida", final: false };

export const isQuotePayable = (quote: ExternalQuote, now: number) =>
  quote.status === "payable" && quote.expiresAt > now;

export const toMinorUnits = (value: unknown, unit: "pesos" | "centavos") => {
  const raw = typeof value === "number" ? String(value) : typeof value === "string" ? value.trim() : "";
  if (unit === "centavos") {
    if (!/^\d{1,11}$/.test(raw)) throw new Error("Invalid amount");
    return Number(raw);
  }
  if (!/^\d{1,9}(\.\d{1,2})?$/.test(raw)) throw new Error("Invalid amount");
  const [whole, cents = ""] = raw.split(".");
  return Number(whole) * 100 + Number(cents.padEnd(2, "0"));
};

const PROVIDER_ACCESS_ERRORS: Record<string, string> = {
  INVALID_CLIENT: "El proveedor rechazo las credenciales de Viggo",
  UNSUPPORTED_GRANT_TYPE: "El proveedor no acepta el tipo de autenticacion de Viggo",
  LOCATION_NOT_ALLOWED: "La ubicacion de Viggo no esta registrada en el proveedor",
  FACILITY_NOT_ALLOWED: "Viggo no tiene permiso para operar en ese estacionamiento del proveedor",
  FACILITY_NOT_FOUND: "El estacionamiento no existe en el proveedor",
  INSUFFICIENT_SCOPE: "La credencial de Viggo no tiene los permisos necesarios en el proveedor",
};

/** The provider refused Viggo's credential or its access to a parking: a configuration problem, not an outage. */
export const providerAccessError = (code: string): CustomError | null =>
  PROVIDER_ACCESS_ERRORS[code] ? new CustomError(502, PROVIDER_ACCESS_ERRORS[code], code) : null;

export const providerHttpError = (status: number): CustomError | null => {
  if (status >= 200 && status < 300) return null;
  if (status === 404 || status === 410) return CustomError.conflict("Ticket externo inexistente o expirado");
  if (status === 409) return CustomError.conflict("El proveedor rechazo la operacion", undefined, "EXTERNAL_PROVIDER_CONFLICT");
  if (status === 429 || status >= 500) return new CustomError(503, "Proveedor externo no disponible", "EXTERNAL_PROVIDER_UNAVAILABLE");
  return new CustomError(502, "Solicitud rechazada por el proveedor", "EXTERNAL_PROVIDER_REJECTED");
};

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
