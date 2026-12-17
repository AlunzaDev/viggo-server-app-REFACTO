/** Amounts are integer minor units. Initially only MXN (two decimals) is supported. */
export interface ExternalQuote {
  reference: string; ticket: string; parking: { id: string; name: string };
  amountMinor: number; currency: string; expiresAt: number;
  status: "payable" | "paid" | "expired";
}
/** A provider's answer about one of its parkings, used to test the connection without a ticket. */
export interface ProviderFacilityStatus {
  name: string; timezone: string; currency: string;
  status: "online" | "degraded" | "maintenance";
  /** Provider server clock, epoch milliseconds. */
  serverTime: number;
}
export type ConfirmationStatus =
  | { state: "applied"; confirmationReference: string }
  | { state: "not_applied" }
  | { state: "unsupported" };
export type ExternalOrderStatus = "quoted" | "payment_pending" | "paid" | "confirmed" | "confirmation_failed" | "expired" | "refunded";
export interface ExternalOrder {
  id: string; provider: string; reference: string; userId: string;
  /** Parking (Viggo project) where the user scanned the ticket. */
  proyectoId: string | null;
  ticket: string; parkingId: string; parkingName: string; amountMinor: number;
  currency: string; expiresAt: number; status: ExternalOrderStatus;
  stripePaymentIntentId: string | null; intentStartedAt: number | null;
  paidAt?: number | null;
  maxExitAt: number | null;
  attempts: number; confirmationReference: string;
}
export interface ExternalIntent {
  id: string; clientSecret: string | null; status: string; amountMinor: number;
  currency: string; orderId: string; userId: string;
}
export interface ExternalOrderFilters {
  id?: string; status?: ExternalOrderStatus; provider?: string; userId?: string; projectId?: string; from?: number; to?: number;
}
export interface ExternalOrderAdmin extends ExternalOrder {
  lastError: string; nextRetryAt: number; leaseUntil: number | null; createdAt: number;
}
export interface ExternalOrderEvent { id: string; kind: string; detail: string; createdAt: number }
export interface ExternalRefund { id: string; status: string; amountMinor: number }

/** The integration that charges in a parking, and the parking's id in the provider's system. */
export interface ProjectPaymentProvider {
  providerId: string;
  parkingId: string;
  provider: import("../../ports/external-payment/external-payment-provider").ExternalPaymentProvider;
}
