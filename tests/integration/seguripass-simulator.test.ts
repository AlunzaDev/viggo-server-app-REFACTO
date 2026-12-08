import { randomUUID } from "node:crypto";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createSeguripassSimulatorApp, SEGURIPASS_TEST, type SeguripassSimulatorState } from "../../scripts/seguripass-simulator";
import { ExternalPaymentService } from "../../src/application/services/external-payment/external-payment.service";
import { PaymentProviderService } from "../../src/application/services/parking/payment-provider.service";
import { PostgresDatabase } from "../../src/data/postgres";
import type { ExternalIntent, ExternalOrder } from "../../src/domain/entities/external-payment/external-payment.entity";
import type { ExternalPaymentGateway } from "../../src/domain/ports/external-payment/external-payment-gateway";
import { PaymentProviderPostgresDatasource } from "../../src/infrastructure/datasources/parking/payment-provider.datasource.postgres";
import { PostgresExternalProviderDirectory } from "../../src/infrastructure/external-payment/provider-directory.postgres";
import { ExternalOrderPostgresRepository } from "../../src/infrastructure/repositories/external-payment/external-order.repository.postgres";
import { PaymentProviderRepositoryImpl } from "../../src/infrastructure/repositories/parking/payment-provider.repository.impl";

class FakeStripe implements ExternalPaymentGateway {
  intents = new Map<string, ExternalIntent>();

  async create(order: ExternalOrder) {
    const intent = this.intents.get(order.id) ?? {
      id: `pi_${order.id}`,
      orderId: order.id,
      userId: order.userId,
      amountMinor: order.amountMinor,
      currency: order.currency,
      clientSecret: "secret",
      status: "requires_payment_method" as const,
    };
    this.intents.set(order.id, intent);
    return { ...intent };
  }

  async retrieve(id: string) { return { ...[...this.intents.values()].find((item) => item.id === id)! }; }
  async cancel(id: string) { return this.retrieve(id); }
  async refund(intentId: string, orderId: string) {
    const intent = await this.retrieve(intentId);
    return { id: `refund_${orderId}`, status: "succeeded", amountMinor: intent.amountMinor };
  }
  succeed(orderId: string) {
    const intent = this.intents.get(orderId)!;
    intent.status = "succeeded";
    return { ...intent };
  }
}

const db = () => PostgresDatabase.client;
const directory = new PostgresExternalProviderDirectory(true);
const catalog = new PaymentProviderService(new PaymentProviderRepositoryImpl(new PaymentProviderPostgresDatasource()), directory, true);
const orders = new ExternalOrderPostgresRepository();
const stripe = new FakeStripe();
const service = new ExternalPaymentService(orders, directory, stripe);
const tag = randomUUID().slice(0, 8);
const providerIds: string[] = [];
const projectIds: string[] = [];
const servers: Server[] = [];
let userId = "";

const credentials = (clientSecret: string = SEGURIPASS_TEST.clientSecret) => JSON.stringify({
  clientId: SEGURIPASS_TEST.clientId,
  clientSecret,
  clientLocationId: SEGURIPASS_TEST.clientLocationId,
  terminalId: SEGURIPASS_TEST.terminalId,
});

const simulator = async (options: Parameters<typeof createSeguripassSimulatorApp>[0] = {}) => {
  const app = createSeguripassSimulatorApp(options);
  const server = app.listen(0, "127.0.0.1");
  servers.push(server);
  await new Promise<void>((resolve) => server.once("listening", resolve));
  return {
    baseUrl: `http://127.0.0.1:${(server.address() as AddressInfo).port}/v1/`,
    state: app.locals.simulator as SeguripassSimulatorState,
  };
};

const provider = async (baseUrl: string, credential = credentials()) => {
  const created = await catalog.create({
    nombre: `seguripass-${tag}-${providerIds.length}`,
    integration: "adapter",
    adapter: "seguripass",
    baseUrl,
    credential,
    active: true,
    timeoutMs: 2000,
    authHeader: "",
  });
  providerIds.push(created.id);
  await db().paymentProvider.update({ where: { id: created.id }, data: { active: true, verifiedAt: new Date() } });
  return created.id;
};

const project = async (paymentProviderId: string) => {
  const id = randomUUID();
  await db().proyecto.create({ data: {
    id,
    nombre: `SeguriPass ${tag}`,
    coordinates: [],
    ciudad: "GDL",
    identificador: `${tag}-${id}`,
    paymentProviderId,
    externalParkingId: SEGURIPASS_TEST.facilityId,
  } });
  projectIds.push(id);
  return id;
};

const parking = async (options: Parameters<typeof createSeguripassSimulatorApp>[0] = {}, credential = credentials()) => {
  const local = await simulator(options);
  const providerId = await provider(local.baseUrl, credential);
  return { ...local, providerId, projectId: await project(providerId) };
};

beforeAll(async () => {
  await PostgresDatabase.connect({ databaseUrl: process.env.DATABASE_URL!, poolMax: 4 });
  userId = (await db().usuario.create({ data: {
    nombre: "SeguriPass",
    apellido: "Simulator",
    password: "hash",
    correo: `seguripass-${tag}@example.test`,
    telefono: `sp${tag}`,
    emailValidated: true,
    allowedApps: ["OPERATIVE_MOBILE"],
  } })).id;
});

afterAll(async () => {
  await Promise.all(servers.map((server) => new Promise<void>((resolve) => server.close(() => resolve()))));
  const orderIds = (await db().externalPaymentOrder.findMany({ where: { usuarioId: userId }, select: { id: true } })).map(({ id }) => id);
  await db().operationalIncident.deleteMany({ where: { incidentKey: { in: orderIds.map((id) => `external-payment:${id}`) } } });
  await db().externalPaymentEvent.deleteMany({ where: { orderId: { in: orderIds } } });
  await db().payment.deleteMany({ where: { usuarioId: userId } });
  await db().externalPaymentOrder.deleteMany({ where: { usuarioId: userId } });
  await db().proyecto.deleteMany({ where: { id: { in: projectIds } } });
  await db().paymentProvider.deleteMany({ where: { id: { in: providerIds } } });
  await db().usuario.delete({ where: { id: userId } });
  await PostgresDatabase.disconnect();
});

describe("SeguriPass simulator through the real provider directory", () => {
  it("quotes, charges and confirms an order with the simulator paymentId", async () => {
    const local = await parking();
    const order = await service.resolve(userId, local.projectId, SEGURIPASS_TEST.tickets.open);
    await service.createPaymentIntent(userId, order.id);
    await service.acceptSucceeded(stripe.succeed(order.id));
    await service.runOnce();

    const row = await db().externalPaymentOrder.findUniqueOrThrow({ where: { id: order.id } });
    const response = [...local.state.payments.values()][0].response;
    const group = (response.groups as Array<{ maxExitAt: string }>)[0];
    const receivedAt = Date.parse(String(response.receivedAt));
    expect(row).toMatchObject({ status: "confirmed", amountMinor: 12550, attempts: 1,
      maxExitAt: new Date(receivedAt + 600_000) });
    expect(row.maxExitAt?.getTime()).toBe(Date.parse(group.maxExitAt));
    expect(await service.get(userId, order.id)).toMatchObject({ maxExitAt: row.maxExitAt?.getTime() });
    expect(row.confirmationReference).toMatch(/^payment_/);
    expect(local.state.payments.size).toBe(1);
  });

  it("settles an old paidAt that is still inside the quoted validity", async () => {
    let clock = Date.now();
    const local = await parking({ now: () => clock });
    const order = await service.resolve(userId, local.projectId, SEGURIPASS_TEST.tickets.open);
    await service.createPaymentIntent(userId, order.id);
    await service.acceptSucceeded(stripe.succeed(order.id));
    clock += 5 * 60_000;
    await service.runOnce();
    expect(await db().externalPaymentOrder.findUniqueOrThrow({ where: { id: order.id } }))
      .toMatchObject({ status: "confirmed", attempts: 1 });
  });

  it("renews an expired token and completes the operation", async () => {
    const local = await parking({ expireNextToken: true });
    const order = await service.resolve(userId, local.projectId, SEGURIPASS_TEST.tickets.open);
    expect(order.status).toBe("quoted");
    expect(local.state.tokenRequests).toBe(2);
  });

  it("returns the original payment when confirmation is repeated after a lost response", async () => {
    const local = await parking();
    const order = await service.resolve(userId, local.projectId, SEGURIPASS_TEST.tickets.open);
    const stored = await db().externalPaymentOrder.findUniqueOrThrow({ where: { id: order.id } });
    const remote = await directory.forProject(local.projectId);
    const input = {
      reference: stored.reference,
      paymentReference: "pi_lost_response",
      amountMinor: order.amountMinor,
      currency: order.currency,
      idempotencyKey: `external-confirm:${order.id}`,
      paidAt: Date.now(),
      parkingId: SEGURIPASS_TEST.facilityId,
    };
    const first = await remote.provider.confirmPayment(input);
    const repeated = await remote.provider.confirmPayment(input);
    expect(repeated).toEqual(first);
    expect(local.state.payments.size).toBe(1);
  });

  it("sends a paidAt over one minute in the future to review without retrying forever", async () => {
    let clock = Date.now();
    const local = await parking({ now: () => clock });
    const order = await service.resolve(userId, local.projectId, SEGURIPASS_TEST.tickets.open);
    await service.createPaymentIntent(userId, order.id);
    await service.acceptSucceeded(stripe.succeed(order.id));
    clock -= 2 * 60 * 1000;
    await service.runOnce();
    await service.runOnce();

    const row = await db().externalPaymentOrder.findUniqueOrThrow({ where: { id: order.id } });
    expect(row).toMatchObject({ status: "confirmation_failed", attempts: 1, lastError: "EXTERNAL_CONFIRMATION_EXHAUSTED" });
    expect(local.state.payments.size).toBe(0);
  });

  it("sends a partial payment after expiration to review", async () => {
    let clock = Date.now();
    const local = await parking({ now: () => clock, amountGrowthMinorPerMinute: 100 });
    const order = await service.resolve(userId, local.projectId, SEGURIPASS_TEST.tickets.open);
    await service.createPaymentIntent(userId, order.id);
    await service.acceptSucceeded(stripe.succeed(order.id));
    clock += 11 * 60_000;
    await db().externalPaymentOrder.update({ where: { id: order.id }, data: { paidAt: new Date(clock) } });
    await service.runOnce();
    const row = await db().externalPaymentOrder.findUniqueOrThrow({ where: { id: order.id } });
    expect(row).toMatchObject({ status: "confirmation_failed", attempts: 1, lastError: "EXTERNAL_CONFIRMATION_EXHAUSTED" });
    expect([...local.state.payments.values()][0]?.response).toMatchObject({ settlement: "partial", balanceDueMinor: 1100 });
  });

  it("translates paid, closed and missing tickets for the app", async () => {
    const local = await parking();
    await expect(service.resolve(userId, local.projectId, SEGURIPASS_TEST.tickets.paid))
      .rejects.toMatchObject({ statusCode: 409, code: "TICKET_ALREADY_PAID", details: { maxExitAt: expect.any(Number) } });
    await expect(service.resolve(userId, local.projectId, SEGURIPASS_TEST.tickets.closed))
      .rejects.toMatchObject({ statusCode: 409, code: "TICKET_NOT_FOUND" });
    await expect(service.resolve(userId, local.projectId, SEGURIPASS_TEST.tickets.missing))
      .rejects.toMatchObject({ statusCode: 409, code: "TICKET_NOT_FOUND" });
  });

  it("reports bad SeguriPass credentials as provider unavailable", async () => {
    const local = await parking({}, credentials("wrong-secret"));
    await expect(service.resolve(userId, local.projectId, SEGURIPASS_TEST.tickets.open))
      .rejects.toMatchObject({ statusCode: 503, code: "EXTERNAL_PROVIDER_UNAVAILABLE" });
  });
});
