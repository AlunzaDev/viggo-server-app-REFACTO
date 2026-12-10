import type {
  ExternalIntent, ExternalOrder, ExternalOrderAdmin, ExternalOrderEvent,
  ExternalOrderFilters, ExternalQuote, ExternalRefund,
} from "../../entities/external-payment/external-payment.entity";
import type { ConfirmationFailure } from "../../policies/external-payment/external-payment-policy";

export abstract class ExternalOrderRepository {
  abstract listAdmin(filters: ExternalOrderFilters, page: number, limit: number): Promise<{ total: number; orders: ExternalOrderAdmin[] }>;
  abstract events(id: string, page: number, limit: number): Promise<{ total: number; events: ExternalOrderEvent[] }>;
  abstract retryConfirmation(id: string, actorId: string, reason: string, intent: ExternalIntent, now: number): Promise<void>;
  /**
   * Returns the live order for the quote's reference, or creates one. A quote nobody started
   * paying is replaced once it expires, so the ticket can be quoted (and paid) again.
   */
  abstract saveQuote(userId: string, provider: string, quote: ExternalQuote, now: number, proyectoId?: string | null): Promise<ExternalOrder>;
  abstract find(id: string): Promise<ExternalOrder | null>;
  abstract beginIntent(id: string, now: number): Promise<ExternalOrder>;
  abstract attachIntent(order: ExternalOrder, intent: ExternalIntent): Promise<void>;
  /** Order and payments history are updated in a single transaction. */
  abstract markPaid(order: ExternalOrder, intent: ExternalIntent, now: number): Promise<void>;
  abstract expire(id: string): Promise<void>;
  abstract deferPending(id: string, now: number): Promise<void>;
  abstract pending(limit: number): Promise<ExternalOrder[]>;
  abstract claimConfirmation(id: string, lease: string, now: number): Promise<ExternalOrder | null>;
  abstract confirmed(id: string, lease: string, reference: string, now: number, maxExitAt?: number): Promise<void>;
  /** Without `failure` the attempts ran out after asking the provider; with it, the provider's error is kept. */
  abstract confirmationFailed(id: string, lease: string, now: number, maxAttempts: number, failure?: ConfirmationFailure): Promise<void>;
  abstract flagReview(id: string, reason: string, now: number): Promise<void>;
  /**
   * The provider says it already applied the confirmation of an order the worker holds (lease)
   * or of one in review (no lease, actor given). Same effects as `confirmed`.
   */
  abstract confirmedByStatusCheck(id: string, reference: string, now: number, by: { lease: string } | { actorId: string }): Promise<boolean>;
  /**
   * Holds an order in review while it is refunded, so a manual retry cannot send it to the
   * provider meanwhile. False if it is no longer refundable or someone else holds it.
   */
  abstract beginRefund(id: string, lease: string, now: number): Promise<boolean>;
  abstract refunded(id: string, lease: string, refund: ExternalRefund, actorId: string, reason: string, now: number): Promise<void>;
  abstract releaseRefund(id: string, lease: string): Promise<void>;
}
