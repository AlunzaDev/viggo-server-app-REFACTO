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
type Ticket = { barCode: string; amountMinor: number; state: TicketState };
type Quote = { id: string; ticket: Ticket; version: number; expiresAt: number };
type Payment = { paymentId: string; paymentReference: string; response: PaymentResponse };
type PaymentResponse = { paymentId: string; status: "completed"; settlement: "full"; balanceDueMinor: 0 };

export interface SeguripassSimulatorOptions {
  now?: () => number;
  expireNextToken?: boolean;
}

export interface SeguripassSimulatorState {
  tokenRequests: number;
  payments: Map<string, Payment>;
  expireNextToken(): void;
}

const QUOTE_TTL_MS = 10 * 60 * 1000;
const PAID_AT_TOLERANCE_MS = 5 * 60 * 1000;
const TOKEN_TTL_SECONDS = 1800;

const providerDate = (milliseconds: number) => new Date(milliseconds).toISOString().replace("Z", "0000+00:00");
const text = (value: unknown) => typeof value === "string" ? value.trim() : "";
const traceId = (req: Request) => text(req.header("X-Viggo-Request-Id")) || randomUUID();
const fail = (req: Request, res: Response, status: number, code: string, message: string) =>
  res.status(status).json({ error: { code, message, traceId: traceId(req) } });

export const createSeguripassSimulatorApp = (options: SeguripassSimulatorOptions = {}) => {
  const now = options.now ?? Date.now;
  let expireNextToken = options.expireNextToken ?? false;
  const tickets = new Map<string, Ticket>([
    [SEGURIPASS_TEST.tickets.open, { barCode: SEGURIPASS_TEST.tickets.open, amountMinor: 12550, state: "open" }],
    [SEGURIPASS_TEST.tickets.openAlternate, { barCode: SEGURIPASS_TEST.tickets.openAlternate, amountMinor: 12550, state: "open" }],
    [SEGURIPASS_TEST.tickets.paid, { barCode: SEGURIPASS_TEST.tickets.paid, amountMinor: 8000, state: "paid" }],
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
    if (grantType !== "client_credentials" || clientId !== SEGURIPASS_TEST.clientId ||
      clientSecret !== SEGURIPASS_TEST.clientSecret || clientLocationId !== SEGURIPASS_TEST.clientLocationId ||
      (terminalId !== undefined && terminalId !== SEGURIPASS_TEST.terminalId)) {
      return fail(req, res, 401, "INVALID_CLIENT", "Invalid client credentials");
    }
    if (facilityId !== SEGURIPASS_TEST.facilityId) {
      return fail(req, res, 403, "FACILITY_NOT_ALLOWED", "Facility is not authorized for this client location");
    }
    const accessToken = `sim_${randomUUID()}`;
    tokens.set(accessToken, { facilityId, expiresAt: expireNextToken ? now() - 1 : now() + TOKEN_TTL_SECONDS * 1000 });
    expireNextToken = false;
    return res.json({ tokenType: "Bearer", accessToken, expiresIn: TOKEN_TTL_SECONDS });
  });

  app.use("/v1/facilities/:facilityId", (req, res, next) => {
    const bearer = text(req.header("Authorization"));
    const token = bearer.startsWith("Bearer ") ? tokens.get(bearer.slice(7)) : undefined;
    if (!token || token.expiresAt <= now() || token.facilityId !== req.params.facilityId) {
      return fail(req, res, 401, "INVALID_TOKEN", "The access token is invalid or expired");
    }
    return next();
  });

  app.post("/v1/facilities/:facilityId/parking-quotes", (req, res) => {
    const barCode = text(req.body?.barCode);
    const ticket = tickets.get(barCode);
    if (!ticket) return fail(req, res, 404, "TICKET_NOT_FOUND", "Parking ticket was not found");
    if (ticket.state === "paid") return fail(req, res, 409, "TICKET_ALREADY_PAID", "Parking ticket is already paid");
    if (ticket.state === "closed") return fail(req, res, 409, "TICKET_CLOSED", "Parking ticket is closed");

    const previous = activeQuoteByTicket.get(barCode);
    let quote = previous ? quotes.get(previous) : undefined;
    if (!quote || quote.expiresAt <= now()) {
      quote = { id: `quote_${randomUUID()}`, ticket, version: 1, expiresAt: now() + QUOTE_TTL_MS };
      quotes.set(quote.id, quote);
      activeQuoteByTicket.set(barCode, quote.id);
    }
    return res.json({
      view: "payable",
      quoteId: quote.id,
      version: quote.version,
      status: "active",
      expiresAt: providerDate(quote.expiresAt),
      currency: { code: "MXN", exponent: 2 },
      groups: [{
        type: "parkingTicket",
        groupName: "Estacionamiento Viggo Test",
        document: { barCode: ticket.barCode },
      }],
      totals: { amountDueMinor: ticket.amountMinor },
    });
  });

  app.post("/v1/facilities/:facilityId/quotes/:quoteId/payments", (req, res) => {
    const key = text(req.header("Idempotency-Key"));
    if (!key) return fail(req, res, 400, "IDEMPOTENCY_KEY_REQUIRED", "Idempotency-Key header is required");
    const previous = payments.get(key);
    if (previous) return res.json(previous.response);

    const quote = quotes.get(String(req.params.quoteId));
    if (!quote) return fail(req, res, 404, "QUOTE_NOT_FOUND", "Quote was not found");
    if (quote.expiresAt <= now()) return fail(req, res, 409, "QUOTE_EXPIRED", "Quote has expired");
    if (quote.ticket.state === "paid") return fail(req, res, 409, "QUOTE_ALREADY_PAID", "Quote has already been paid");

    const paymentReference = text(req.body?.paymentReference);
    if (paymentReferences.has(paymentReference)) {
      return fail(req, res, 409, "DUPLICATE_PAYMENT_REFERENCE", "Payment reference has already been used");
    }
    const currency = text(req.body?.amount?.currency?.code).toUpperCase();
    const amountMinor = req.body?.amount?.totalMinor;
    if (currency !== "MXN" || amountMinor !== quote.ticket.amountMinor || req.body?.quoteVersion !== quote.version) {
      return fail(req, res, 422, "AMOUNT_MISMATCH", "Payment amount or currency does not match the quote");
    }
    const paidAt = Date.parse(text(req.body?.paidAt));
    if (!Number.isFinite(paidAt) || Math.abs(paidAt - now()) > PAID_AT_TOLERANCE_MS) {
      return fail(req, res, 422, "PAID_AT_OUT_OF_RANGE", "paidAt is outside the allowed range");
    }

    const paymentId = `payment_${randomUUID()}`;
    const response: PaymentResponse = { paymentId, status: "completed", settlement: "full", balanceDueMinor: 0 };
    payments.set(key, { paymentId, paymentReference, response });
    paymentReferences.add(paymentReference);
    quote.ticket.state = "paid";
    return res.json(response);
  });

  app.get("/v1/facilities/:facilityId/status", (req, res) => res.json({
    facilityId: req.params.facilityId,
    name: "Estacionamiento Viggo Test",
    timeZone: "America/Mexico_City",
    currency: { code: "MXN", exponent: 2 },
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
