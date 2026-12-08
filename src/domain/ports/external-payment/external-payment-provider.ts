import type { ConfirmationStatus, ExternalQuote, ProviderFacilityStatus } from "../../entities/external-payment/external-payment.entity";

export interface ExternalPaymentProvider {
  /** Catalog id of the provider; stored on its orders. */
  readonly code: string;
  /** `parkingId` is the parking's id in the provider's system (externalParkingId). */
  resolveOrder(qr: string, parkingId: string): Promise<ExternalQuote>;
  /** Must deduplicate by idempotencyKey, including after an ambiguous timeout. */
  confirmPayment(input: {
    reference: string; paymentReference: string; amountMinor: number;
    currency: string; idempotencyKey: string; paidAt?: number; parkingId?: string;
  }): Promise<{ confirmationReference: string; maxExitAt?: number }>;
  /**
   * Whether the provider already applied the confirmation sent with this key (e.g. it applied
   * it but its answer was lost). Providers without the query answer "unsupported".
   */
  confirmationStatus?(input: { reference: string; idempotencyKey: string }): Promise<ConfirmationStatus>;
  /** State of one of its parkings; null when the provider's API has no such query. */
  facilityStatus?(parkingId: string): Promise<ProviderFacilityStatus | null>;
}
