import type { ProjectPaymentProvider } from "../../entities/external-payment/external-payment.entity";
import type { ExternalPaymentProvider } from "./external-payment-provider";

/**
 * Integrations built from the payment provider catalog. Configuration is read on every call,
 * so a provider can be reconfigured (URL, credential, active) without a restart.
 */
export abstract class ExternalProviderDirectory {
  /** The provider of the parking; a CustomError explains why it cannot charge there. */
  abstract forProject(proyectoId: string): Promise<ProjectPaymentProvider>;
  /**
   * A catalog provider with its current configuration (to confirm its orders). `includeInactive`
   * only for the connection test, which runs before activating it.
   */
  abstract forProvider(providerId: string, options?: { includeInactive?: boolean; parkingId?: string }): Promise<ExternalPaymentProvider>;
}
