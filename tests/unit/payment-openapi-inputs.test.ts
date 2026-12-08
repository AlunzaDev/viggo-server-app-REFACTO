import { describe, expect, it } from "vitest";
import { CreatePensionSchema, CreatePensionInputSchema } from "../../src/domain/dtos/pension/create-pension.dto";
import { UpdatePensionSchema, UpdatePensionInputSchema } from "../../src/domain/dtos/pension/update-pension.dto";
import { CreatePensionPassSchema, CreatePensionPassInputSchema } from "../../src/domain/dtos/pension/create-pension-pass.dto";
import { UpdatePensionPassSchema, UpdatePensionPassInputSchema } from "../../src/domain/dtos/pension/update-pension-pass.dto";
import { CreateMobileTicketSchema, CreateMobileTicketInputSchema, ExitMobileTicketSchema, ExitMobileTicketInputSchema, PensionPassAccessSchema, PensionPassAccessInputSchema, MobileHistoryQuerySchema, MobileHistoryInputSchema, PensionPassAccessParamsSchema, PensionPassAccessParamsInputSchema, TicketPaymentIntentSchema, TicketPaymentIntentParamsInputSchema } from "../../src/domain/dtos/mobile/mobile-operation.dto";
import { MobilePaymentSchema, PaymentResponseSchema, MobileOperationSchema } from "../../src/presentation/openapi/payment-schemas";
import { ExternalOrderSchema, ExternalOrderAdminSchema, ExternalProviderCheckSchema } from "../../src/presentation/openapi/external-payment-schemas";
import { z } from "../../src/presentation/openapi/zod";

const schedule = Array.from({ length: 7 }, (_, weekDay) => ({ weekDay, from: [0, 0], to: [23, 59] }));
const body = { moduleToken: "signed-token", projectId: "project" };
const canonicalCases: { name: string; input: z.ZodType; runtime: z.ZodType; value: unknown }[] = [
  { name: "crear pensión", input: CreatePensionInputSchema, runtime: CreatePensionSchema, value: { proyecto: "p", nombre: "Mensual", validez: schedule, precio: 1000 } },
  { name: "actualizar pensión", input: UpdatePensionInputSchema, runtime: UpdatePensionSchema, value: { precio: 900, estado: true } },
  { name: "crear pase", input: CreatePensionPassInputSchema, runtime: CreatePensionPassSchema, value: { name: "Pase", pension: "p", idPass: "123", created: 10 } },
  { name: "actualizar pase", input: UpdatePensionPassInputSchema, runtime: UpdatePensionPassSchema, value: { from: 10, to: 20 } },
  { name: "entrada", input: CreateMobileTicketInputSchema, runtime: CreateMobileTicketSchema, value: body },
  { name: "salida", input: ExitMobileTicketInputSchema, runtime: ExitMobileTicketSchema, value: body },
  { name: "acceso", input: PensionPassAccessInputSchema, runtime: PensionPassAccessSchema, value: body },
  { name: "historial", input: MobileHistoryInputSchema, runtime: MobileHistoryQuerySchema, value: { page: 2, limit: 10, from: 10 } },
  { name: "parámetro de pase", input: PensionPassAccessParamsInputSchema, runtime: PensionPassAccessParamsSchema, value: { id: "pass" } },
  { name: "parámetro de ticket", input: TicketPaymentIntentParamsInputSchema, runtime: TicketPaymentIntentSchema, value: { ticketId: "ticket" } },
];

describe("Entradas publicadas de pensiones y mobile", () => {
  it.each(canonicalCases)("acepta y conserva la interpretación de $name", ({ input, runtime, value }) => {
    expect(runtime.parse(input.parse(value))).toEqual(runtime.parse(value));
  });
  it("rechaza una entrada sin token o sin proyecto", () => {
    for (const schema of [CreateMobileTicketInputSchema, ExitMobileTicketInputSchema, PensionPassAccessInputSchema]) {
      expect(schema.safeParse({ projectId: "p" }).success).toBe(false);
      expect(schema.safeParse({ moduleToken: "t" }).success).toBe(false);
    }
  });
  it("rechaza los campos obligatorios ausentes de una pensión y un pase", () => {
    expect(CreatePensionInputSchema.safeParse({ nombre: "P" }).success).toBe(false);
    expect(CreatePensionPassInputSchema.safeParse({ name: "P" }).success).toBe(false);
  });
});

const payment = { id: "p", type: "ticket", concept: "Ticket", amount: 40, currency: "MXN", status: "succeeded", paidAt: 1, reference: { type: "ticket", id: "t" } };
const order = { id: "o", provider: "seguripass", proyectoId: null, ticket: "123", amountMinor: 4000, currency: "MXN", expiresAt: 10, maxExitAt: null, status: "quoted" };

describe("Salidas publicadas de pagos", () => {
  it("distingue la proyección móvil del historial administrativo", () => {
    const mobile = { ...payment, reconciliationStatus: "pending" };
    expect(MobilePaymentSchema.parse(mobile)).toEqual(mobile);
    expect(MobilePaymentSchema.safeParse({ ...mobile, user: "u" }).success).toBe(false);
    expect(PaymentResponseSchema.safeParse({ ...payment, user: "u" }).success).toBe(true);
  });
  it("no expone los campos de administración de una orden móvil", () => {
    const publicOrder = { ...order, parking: { id: "p", name: "Plaza" } };
    expect(ExternalOrderSchema.parse(publicOrder)).toEqual(publicOrder);
    expect(ExternalOrderSchema.parse({ ...publicOrder, maxExitAt: 20 })).toMatchObject({ maxExitAt: 20 });
    expect(ExternalOrderSchema.safeParse({ ...publicOrder, userId: "u" }).success).toBe(false);
  });
  it("documenta los nulos y campos de la orden administrativa", () => {
    const admin = { ...order, reference: "r", userId: "u", parkingId: "p", parkingName: "Plaza", stripePaymentIntentId: null,
      intentStartedAt: null, paidAt: null, attempts: 0, confirmationReference: "", lastError: "", nextRetryAt: 0, leaseUntil: null, createdAt: 1 };
    expect(ExternalOrderAdminSchema.parse(admin)).toEqual(admin);
    expect(ExternalOrderAdminSchema.parse({ ...admin, status: "paid", paidAt: 5 })).toMatchObject({ paidAt: 5 });
    const { paidAt: _paidAt, ...withoutPaidAt } = admin;
    expect(ExternalOrderAdminSchema.safeParse(withoutPaidAt).success).toBe(false);
  });
  it("distingue los tres resultados de consultar al proveedor", () => {
    expect(ExternalProviderCheckSchema.safeParse({ orderId: "o", state: "applied", confirmationReference: "r" }).success).toBe(true);
    expect(ExternalProviderCheckSchema.safeParse({ orderId: "o", state: "applied" }).success).toBe(false);
    expect(ExternalProviderCheckSchema.safeParse({ orderId: "o", state: "not_applied" }).success).toBe(true);
    expect(ExternalProviderCheckSchema.safeParse({ orderId: "o", state: "unsupported" }).success).toBe(true);
  });
  it("conserva el error como dato de la operación y los timestamps opcionales", () => {
    const operation = { operationId: "o", idempotencyKey: "key", type: "CREATE_TICKET", installationId: "i", proyectoId: "p", userId: "u",
      payload: { moduleToken: "token" }, status: "completed", error: "", attempts: 1, maxAttempts: 3, createdAt: 1, updatedAt: 2,
      result: { ticket: { uid: "ticket", monto: 40, pagado: false, proyecto: { _id: "p" } } } };
    expect(MobileOperationSchema.parse(operation)).toEqual(operation);
  });
});
