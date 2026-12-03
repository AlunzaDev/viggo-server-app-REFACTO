import { ExternalPaymentService } from "../../application/services/external-payment/external-payment.service";
import { PostgresExternalProviderDirectory } from "../../infrastructure/external-payment/provider-directory.postgres";
import { StripeExternalGateway } from "../../infrastructure/external-payment/stripe-external.gateway";
import { ExternalOrderPostgresRepository } from "../../infrastructure/repositories/external-payment/external-order.repository.postgres";

export const buildExternalOrderRepository = () => new ExternalOrderPostgresRepository();

/** Providers come from the payment provider catalog: no provider is hard-coded. */
export const buildExternalPaymentService = () => new ExternalPaymentService(
  buildExternalOrderRepository(),
  new PostgresExternalProviderDirectory(),
  new StripeExternalGateway(),
);
