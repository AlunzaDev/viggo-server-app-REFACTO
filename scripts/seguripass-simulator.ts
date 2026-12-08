import { randomUUID } from "node:crypto";
import express, { type Request, type Response } from "express";

export const SEGURIPASS_TEST = {
  facilityId: "facility-viggo-test",
  clientId: "viggo-test-client",
  clientSecret: "viggo-test-secret",
  clientLocationId: "location-viggo-test",
  terminalId: "terminal-viggo-test",
  tickets: {
    open: "750100000000000000000001",
    openAlternate: "750100000000000000000005",
    paid: "750100000000000000000002",
    closed: "750100000000000000000003",
    missing: "750100000000000000000004",
  },
} as const;

type TicketState = "open" | "paid" | "closed";
type Ticket = { barCode: string; amountMinor: number; state: TicketState; maxExitAt?: number };
type Quote = { id: string; ticket: Ticket; amountMinor: number; version: number; createdAt: number; versionCreatedAt: number; expiresAt: number; status: "active" | "partiallyPaid" | "paid" };
type Payment = { paymentId: string; paymentReference: string; response: PaymentResponse };
type PaymentResponse = Record<string, unknown> & { paymentId: string; status: "completed"; settlement: "full" | "partial"; balanceDueMinor: number };

export interface SeguripassSimulatorOptions {
  now?: () => number;
  expireNextToken?: boolean;
  amountGrowthMinorPerMinute?: number;
  exitWindowSeconds?: number;
  facilityStatus?: "online" | "degraded" | "maintenance";
}

export interface SeguripassSimulatorState {
  tokenRequests: number;
  payments: Map<string, Payment>;
  expireNextToken(): void;
}

const QUOTE_TTL_MS = 10 * 60 * 1000;
const TOKEN_TTL_SECONDS = 1800;

const providerDate = (milliseconds: number) => {
  const local = new Date(milliseconds - 6 * 60 * 60 * 1000).toISOString().replace("Z", "0000-06:00");
  return local;
};
const text = (value: unknown) => typeof value === "string" ? value.trim() : "";
const traceId = (req: Request) => text(req.header("X-Viggo-Request-Id")) || randomUUID();
const fail = (req: Request, res: Response, status: number, code: string, message: string, details?: Record<string, unknown>) =>
  res.status(status).json({ error: { code, message, traceId: traceId(req), ...(details ? { details } : {}) } });

export const createSeguripassSimulatorApp = (options: SeguripassSimulatorOptions = {}) => {
  const now = options.now ?? Date.now;
  const amountGrowthMinorPerMinute = options.amountGrowthMinorPerMinute ?? 0;
  const exitWindowSeconds = options.exitWindowSeconds ?? 600;
  let expireNextToken = options.expireNextToken ?? false;
  const tickets = new Map<string, Ticket>([
    [SEGURIPASS_TEST.tickets.open, { barCode: SEGURIPASS_TEST.tickets.open, amountMinor: 12550, state: "open" }],
    [SEGURIPASS_TEST.tickets.openAlternate, { barCode: SEGURIPASS_TEST.tickets.openAlternate, amountMinor: 12550, state: "open" }],
    [SEGURIPASS_TEST.tickets.paid, { barCode: SEGURIPASS_TEST.tickets.paid, amountMinor: 8000, state: "paid", maxExitAt: now() + exitWindowSeconds * 1000 }],
    [SEGURIPASS_TEST.tickets.closed, { barCode: SEGURIPASS_TEST.tickets.closed, amountMinor: 5000, state: "closed" }],
  ]);
  const quotes = new Map<string, Quote>();
  const activeQuoteByTicket = new Map<string, string>();
  const tokens = new Map<string, { facilityId: string; expiresAt: number }>();
  const payments = new Map<string, Payment>();
  const paymentReferences = new Set<string>();
  const state: SeguripassSimulatorState = {
    tokenRequests: 0,
    payments,
    expireNextToken: () => { expireNextToken = true; },
  };
  const app = express();
  app.locals.simulator = state;
  app.use(express.json({ limit: "16kb" }));

  app.post("/v1/auth/token", (req, res) => {
    state.tokenRequests++;
    const { grantType, clientId, clientSecret, clientLocationId, facilityId, terminalId } = req.body ?? {};
    if (grantType !== "client_credentials") {
      return fail(req, res, 400, "UNSUPPORTED_GRANT_TYPE", "grantType must be client_credentials");
    }
    if (clientId !== SEGURIPASS_TEST.clientId || clientSecret !== SEGURIPASS_TEST.clientSecret) {
      return fail(req, res, 401, "INVALID_CLIENT", "Invalid client credentials");
    }
    if (clientLocationId !== SEGURIPASS_TEST.clientLocationId) {
      return fail(req, res, 403, "LOCATION_NOT_ALLOWED", "Client location is not registered for this client");
    }
    if (facilityId !== SEGURIPASS_TEST.facilityId) {
      return fail(req, res, 403, "FACILITY_NOT_ALLOWED", "Facility is not authorized for this client location");
    }
    const accessToken = `sim_${randomUUID()}`;
    const issuedAt = now();
    tokens.set(accessToken, { facilityId, expiresAt: expireNextToken ? issuedAt - 1 : issuedAt + TOKEN_TTL_SECONDS * 1000 });
    expireNextToken = false;
    res.setHeader("Cache-Control", "no-store");
    return res.json({
      tokenType: "Bearer", accessToken, expiresIn: TOKEN_TTL_SECONDS,
      issuedAt: providerDate(issuedAt), expiresAt: providerDate(issuedAt + TOKEN_TTL_SECONDS * 1000),
      scope: "facility:read quotes:create quotes:read payments:create",
      context: { actorType: "service", clientId, clientLocationId, ...(terminalId ? { terminalId } : {}), facilityId },
    });
  });

  app.use("/v1/facilities/:facilityId", (req, res, next) => {
    const bearer = text(req.header("Authorization"));
    const token = bearer.startsWith("Bearer ") ? tokens.get(bearer.slice(7)) : undefined;
    if (!token || token.expiresAt <= now()) {
      return fail(req, res, 401, "INVALID_TOKEN", "The access token is invalid or expired");
    }
    if (token.facilityId !== req.params.facilityId) {
      return fail(req, res, 403, "FACILITY_NOT_ALLOWED", "The access token belongs to another facility");
    }
    return next();
  });

  app.post("/v1/facilities/:facilityId/parking-quotes", (req, res) => {
    const barCode = text(req.body?.barCode);
    const ticket = tickets.get(barCode);
    if (!ticket) return fail(req, res, 404, "TICKET_NOT_FOUND", "Parking ticket was not found");
    if (ticket.state === "paid" && ticket.maxExitAt && ticket.maxExitAt > now()) {
      return fail(req, res, 409, "TICKET_ALREADY_PAID", "Parking ticket is already paid", {
        documentStatus: "paid", maxExitAt: providerDate(ticket.maxExitAt),
      });
    }
    if (ticket.state === "paid") { ticket.state = "open"; ticket.maxExitAt = undefined; activeQuoteByTicket.delete(barCode); }
    if (ticket.state === "closed") return fail(req, res, 404, "TICKET_NOT_FOUND", "Parking ticket was not found");

    const previous = activeQuoteByTicket.get(barCode);
    let quote = previous ? quotes.get(previous) : undefined;
    if (!quote || quote.status !== "active" || quote.expiresAt <= now()) {
      quote = { id: `quote_${randomUUID()}`, ticket, amountMinor: ticket.amountMinor, version: 1, createdAt: now(), versionCreatedAt: now(),
        expiresAt: now() + QUOTE_TTL_MS, status: "active" };
      quotes.set(quote.id, quote);
      activeQuoteByTicket.set(barCode, quote.id);
    }
    return res.status(previous && quotes.get(previous) === quote ? 200 : 201).json({
      view: "payable",
      quoteId: quote.id,
      folio: `Q-${quote.id.slice(-8)}`,
      version: quote.version,
      status: "active",
      createdAt: providerDate(quote.createdAt),
      versionCreatedAt: providerDate(quote.versionCreatedAt),
      expiresAt: providerDate(quote.expiresAt),
      currency: { code: "MXN", exponent: 2 },
      groups: [{
        type: "parkingTicket",
        groupName: "Estacionamiento Viggo Test",
        document: { barCode: ticket.barCode },
      }],
      totals: { amountDueMinor: quote.amountMinor },
    });
  });

  app.post("/v1/facilities/:facilityId/quotes/:quoteId/payments", (req, res) => {
    const key = text(req.header("Idempotency-Key"));
    if (!key) return fail(req, res, 400, "MISSING_IDEMPOTENCY_KEY", "Idempotency-Key header is required");
    const previous = payments.get(key);
    if (previous) return res.status(200).json(previous.response);

    const quote = quotes.get(String(req.params.quoteId));
    if (!quote) return fail(req, res, 404, "QUOTE_NOT_FOUND", "Quote was not found");
    if (quote.ticket.state === "paid") return fail(req, res, 409, "QUOTE_ALREADY_PAID", "Quote has already been paid");

    const paymentReference = text(req.body?.paymentReference);
    if (paymentReferences.has(paymentReference)) {
      return fail(req, res, 409, "DUPLICATE_PAYMENT_REFERENCE", "Payment reference has already been used");
    }
    const currency = text(req.body?.amount?.currency?.code).toUpperCase();
    const amountMinor = req.body?.amount?.totalMinor;
    if (currency !== "MXN" || amountMinor !== quote.amountMinor || req.body?.quoteVersion !== quote.version) {
      return fail(req, res, 422, "AMOUNT_MISMATCH", "Payment amount or currency does not match the quote");
    }
    const paidAt = Date.parse(text(req.body?.paidAt));
    const receivedAt = now();
    if (!Number.isFinite(paidAt) || paidAt > receivedAt + 60_000 || paidAt < quote.versionCreatedAt) {
      return fail(req, res, 422, "PAID_AT_OUT_OF_RANGE", "paidAt is outside the allowed range");
    }

    const elapsedMinutes = Math.floor((paidAt - quote.versionCreatedAt) / 60_000);
    const amountDueMinor = paidAt <= quote.expiresAt ? quote.amountMinor : quote.amountMinor + elapsedMinutes * amountGrowthMinorPerMinute;
    const balanceDueMinor = Math.max(0, amountDueMinor - amountMinor);
    const settlement = balanceDueMinor === 0 ? "full" : "partial";
    const paymentId = `payment_${randomUUID()}`;
    const maxExitAt = receivedAt + exitWindowSeconds * 1000;
    const response: PaymentResponse = {
      paymentId, status: "completed", settlement, quoteId: quote.id, quoteVersion: quote.version,
      paidAt: providerDate(paidAt), receivedAt: providerDate(receivedAt),
      amount: { currency: { code: "MXN", exponent: 2 }, totalMinor: amountMinor },
      method: "card", paymentReference, balanceDueMinor,
      groups: [{ groupId: "grp_1", documentId: `ticket_${quote.ticket.barCode}`, settlement,
        allocatedMinor: amountMinor, balanceDueMinor, documentStatus: settlement === "full" ? "paid" : "open",
        ...(settlement === "full" ? { maxExitAt: providerDate(maxExitAt), exitWindowSeconds } : {}) }],
    };
    payments.set(key, { paymentId, paymentReference, response });
    paymentReferences.add(paymentReference);
    quote.status = settlement === "full" ? "paid" : "partiallyPaid";
    if (settlement === "full") { quote.ticket.state = "paid"; quote.ticket.maxExitAt = maxExitAt; }
    else quote.ticket.amountMinor = balanceDueMinor;
    return res.status(201).json(response);
  });

  app.get("/v1/facilities/:facilityId/status", (req, res) => res.json({
    appName: "SeguriPass Simulator",
    appVersion: "1.1.0",
    apiVersion: "v1",
    buildNumber: "20261125",
    status: options.facilityStatus ?? "online",
    locale: "es-419",
    facility: {
      id: req.params.facilityId,
      name: "Estacionamiento Viggo Test",
      timezone: "America/Mexico_City",
      currency: "MXN",
    },
    serverTime: providerDate(now()),
  }));

  app.use((req, res) => fail(req, res, 404, "NOT_FOUND", "Route was not found"));
  return app;
};

if (require.main === module) {
  const port = Number(process.env.SEGURIPASS_PORT ?? 4020);
  createSeguripassSimulatorApp().listen(port, "127.0.0.1", () => {
    console.log(`SeguriPass simulator listening at http://127.0.0.1:${port}/v1/`);
  });
}
