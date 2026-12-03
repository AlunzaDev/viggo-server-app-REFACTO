import type { ExternalIntent, ExternalOrder, ExternalRefund } from "../../entities/external-payment/external-payment.entity";

export interface ExternalPaymentGateway {
  create(order: ExternalOrder): Promise<ExternalIntent>;
  retrieve(id: string): Promise<ExternalIntent>;
  cancel(id: string): Promise<ExternalIntent>;
  /** Full refund of the order's charge; idempotent per order (never refunds twice). */
  refund(intentId: string, orderId: string): Promise<ExternalRefund>;
}
