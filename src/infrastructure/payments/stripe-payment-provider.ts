import { StripePlugin } from "../../config/plugins/stripe.plugin";
import type { CreatePaymentIntentInput, PaymentProvider } from "../../domain/ports/payments/payment-provider";

export class StripePaymentProvider implements PaymentProvider {
  retrievePaymentIntent(id: string) {
    return StripePlugin.client.paymentIntents.retrieve(id);
  }

  createPaymentIntent(input: CreatePaymentIntentInput, idempotencyKey?: string) {
    return StripePlugin.client.paymentIntents.create(input, idempotencyKey ? { idempotencyKey } : undefined);
  }

  async findCustomerByEmail(email: string) {
    const customers = await StripePlugin.client.customers.list({ email, limit: 1 });
    return customers.data[0] ? { id: customers.data[0].id } : null;
  }

  createCustomer(input: { name: string; email: string }) {
    return StripePlugin.client.customers.create(input);
  }

  createEphemeralKey(customer: string) {
    return StripePlugin.client.ephemeralKeys.create({ customer }, { apiVersion: "2022-08-01" });
  }
}
