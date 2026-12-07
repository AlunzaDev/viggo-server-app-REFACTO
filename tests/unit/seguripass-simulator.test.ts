import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createSeguripassSimulatorApp, SEGURIPASS_TEST } from "../../scripts/seguripass-simulator";

let server: Server;
let base = "";
let clock = Date.parse("2026-12-07T18:00:00.000Z");

const json = async (path: string, init: RequestInit = {}) => {
  const response = await fetch(base + path, init);
  return { status: response.status, body: await response.json() as Record<string, any> };
};

const post = (path: string, body: unknown, headers: Record<string, string> = {}) => json(path, {
  method: "POST",
  headers: { "Content-Type": "application/json", ...headers },
  body: JSON.stringify(body),
});

const token = async (overrides: Record<string, unknown> = {}) => {
  const response = await post("/v1/auth/token", {
    grantType: "client_credentials",
    clientId: SEGURIPASS_TEST.clientId,
    clientSecret: SEGURIPASS_TEST.clientSecret,
    clientLocationId: SEGURIPASS_TEST.clientLocationId,
    facilityId: SEGURIPASS_TEST.facilityId,
    terminalId: SEGURIPASS_TEST.terminalId,
    ...overrides,
  });
  return { ...response, authorization: `Bearer ${response.body.accessToken}` };
};

const quote = (authorization: string, barCode: string = SEGURIPASS_TEST.tickets.open) => post(
  `/v1/facilities/${SEGURIPASS_TEST.facilityId}/parking-quotes`, { barCode }, { Authorization: authorization },
);

const payment = (authorization: string, quoteId: string, key = "payment-key", overrides: Record<string, unknown> = {}) => post(
  `/v1/facilities/${SEGURIPASS_TEST.facilityId}/quotes/${quoteId}/payments`,
  {
    quoteVersion: 1,
    paidAt: new Date(clock).toISOString(),
    amount: { currency: { code: "MXN" }, totalMinor: 12550 },
    method: "card",
    paymentReference: "pi_test",
    ...overrides,
  },
  { Authorization: authorization, "Idempotency-Key": key },
);

beforeEach(async () => {
  clock = Date.parse("2026-12-07T18:00:00.000Z");
  server = createSeguripassSimulatorApp({ now: () => clock }).listen(0, "127.0.0.1");
  await new Promise<void>((resolve) => server.once("listening", resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

afterEach(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
});

describe("SeguriPass simulator", () => {
  it("issues facility-scoped tokens and rejects invalid credentials, facilities and expired tokens", async () => {
    expect((await token({ clientSecret: "wrong" })).status).toBe(401);
    expect((await token({ facilityId: "facility-other" })).status).toBe(403);
    const valid = await token();
    expect(valid.body).toMatchObject({ tokenType: "Bearer", expiresIn: 1800 });

    expect((await post("/v1/facilities/facility-other/parking-quotes", { barCode: SEGURIPASS_TEST.tickets.open },
      { Authorization: valid.authorization })).body.error.code).toBe("INVALID_TOKEN");
    clock += 1800_000;
    expect((await quote(valid.authorization)).body.error.code).toBe("INVALID_TOKEN");
  });

  it("returns a reusable ten-minute quote in the shape expected by the adapter", async () => {
    const authorization = (await token()).authorization;
    const first = await quote(authorization);
    const second = await quote(authorization);
    expect(first.status).toBe(200);
    expect(first.body).toMatchObject({
      view: "payable",
      version: 1,
      status: "active",
      currency: { code: "MXN", exponent: 2 },
      groups: [{ type: "parkingTicket", groupName: "Estacionamiento Viggo Test",
        document: { barCode: SEGURIPASS_TEST.tickets.open } }],
      totals: { amountDueMinor: 12550 },
    });
    expect(first.body.quoteId).toBe(second.body.quoteId);
    expect(first.body.expiresAt).toMatch(/\.\d{7}\+00:00$/);
    expect(Date.parse(first.body.expiresAt) - clock).toBe(600_000);
  });

  it("returns documented ticket and quote errors", async () => {
    const authorization = (await token()).authorization;
    expect((await quote(authorization, SEGURIPASS_TEST.tickets.paid)).body.error.code).toBe("TICKET_ALREADY_PAID");
    expect((await quote(authorization, SEGURIPASS_TEST.tickets.closed)).body.error.code).toBe("TICKET_CLOSED");
    expect((await quote(authorization, SEGURIPASS_TEST.tickets.missing)).body.error.code).toBe("TICKET_NOT_FOUND");
    const missing = await payment(authorization, "missing-quote");
    expect(missing).toMatchObject({ status: 404, body: { error: { code: "QUOTE_NOT_FOUND", traceId: expect.any(String) } } });
  });

  it("registers a payment once for the same idempotency key", async () => {
    const authorization = (await token()).authorization;
    const quoted = await quote(authorization);
    const first = await payment(authorization, quoted.body.quoteId);
    const repeated = await payment(authorization, quoted.body.quoteId, "payment-key", { paymentReference: "different" });
    expect(first).toMatchObject({ status: 200, body: { status: "completed", settlement: "full", balanceDueMinor: 0 } });
    expect(repeated.body).toEqual(first.body);
    expect((await payment(authorization, quoted.body.quoteId, "another-key")).body.error.code).toBe("QUOTE_ALREADY_PAID");
  });

  it("validates idempotency, amount, payment reference, paidAt and expiration", async () => {
    const authorization = (await token()).authorization;
    const quoted = await quote(authorization);
    const path = `/v1/facilities/${SEGURIPASS_TEST.facilityId}/quotes/${quoted.body.quoteId}/payments`;
    expect((await post(path, {}, { Authorization: authorization })).status).toBe(400);
    expect((await payment(authorization, quoted.body.quoteId, "amount", {
      amount: { currency: { code: "USD" }, totalMinor: 12550 },
    }))).toMatchObject({ status: 422, body: { error: { code: "AMOUNT_MISMATCH" } } });
    expect((await payment(authorization, quoted.body.quoteId, "paid-at", {
      paidAt: new Date(clock - 300_001).toISOString(),
    }))).toMatchObject({ status: 422, body: { error: { code: "PAID_AT_OUT_OF_RANGE" } } });

    clock += 600_000;
    expect((await payment(authorization, quoted.body.quoteId, "expired")).body.error.code).toBe("QUOTE_EXPIRED");
  });

  it("rejects a duplicate payment reference in the same facility", async () => {
    const authorization = (await token()).authorization;
    const firstQuote = await quote(authorization);
    expect((await payment(authorization, firstQuote.body.quoteId, "one", { paymentReference: "duplicate" })).status).toBe(200);
    const anotherQuote = await quote(authorization, SEGURIPASS_TEST.tickets.openAlternate);
    expect((await payment(authorization, anotherQuote.body.quoteId, "two", { paymentReference: "duplicate" })).body.error.code)
      .toBe("DUPLICATE_PAYMENT_REFERENCE");
  });

  it("returns facility status with the simulator clock", async () => {
    const authorization = (await token()).authorization;
    const status = await json(`/v1/facilities/${SEGURIPASS_TEST.facilityId}/status`, { headers: { Authorization: authorization } });
    expect(status.body).toMatchObject({ facilityId: SEGURIPASS_TEST.facilityId, timeZone: "America/Mexico_City",
      currency: { code: "MXN", exponent: 2 } });
    expect(Date.parse(status.body.serverTime)).toBe(clock);
  });
});
