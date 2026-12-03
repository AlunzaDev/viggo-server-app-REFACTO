import type { ExternalQuote } from "../../domain/entities/external-payment/external-payment.entity";
import type { ProviderProtocol } from "./http-provider.client";
import {
  standardConfirmationSchema,
  standardConfirmationStatusSchema,
  standardQuoteSchema,
} from "./standard-provider.schemas";

/**
 * "API de proveedores Viggo" v1 (docs/api-proveedores.md). Any provider implementing it is
 * set up with configuration only. Readers throw on anything outside the contract.
 */
export const standardProviderProtocol: ProviderProtocol = {
  quoteRequest: (qr, parkingId) => ({ path: "v1/quotes", body: { qr, parkingId } }),

  readQuote(body): ExternalQuote {
    const quote = standardQuoteSchema.parse(body);
    // Amount limits and currency are enforced by the payment service for every provider.
    return {
      ...quote,
      expiresAt: Date.parse(quote.expiresAt),
    };
  },

  confirmationRequest: ({ reference, paymentReference, amountMinor, currency }) => ({
    path: "v1/confirmations",
    body: { reference, paymentReference, amountMinor, currency },
  }),

  readConfirmation: (body) => standardConfirmationSchema.parse(body),

  confirmationStatusRequest: ({ idempotencyKey }) => ({ method: "GET", path: `v1/confirmations/${encodeURIComponent(idempotencyKey)}` }),

  readConfirmationStatus: (body) => standardConfirmationStatusSchema.parse(body),
};
