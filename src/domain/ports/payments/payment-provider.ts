export type ProviderPaymentIntent = {
  id: string;
  client_secret: string | null;
  amount: number;
  currency: string;
  status: string;
  customer?: unknown;
};

export type CreatePaymentIntentInput = {
  amount: number;
  currency: string;
  customer?: string;
  receipt_email?: string;
  automatic_payment_methods: { enabled: boolean };
  metadata: Record<string, string>;
};

export interface PaymentProvider {
  retrievePaymentIntent(id: string): Promise<ProviderPaymentIntent>;
  createPaymentIntent(input: CreatePaymentIntentInput, idempotencyKey?: string): Promise<ProviderPaymentIntent>;
  findCustomerByEmail(email: string): Promise<{ id: string } | null>;
  createCustomer(input: { name: string; email: string }): Promise<{ id: string }>;
  createEphemeralKey(customer: string): Promise<{ secret?: string }>;
}
