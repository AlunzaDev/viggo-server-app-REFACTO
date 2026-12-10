import { randomUUID } from "node:crypto";
import { ZodError } from "zod";
import type { ConfirmationStatus, ExternalQuote, ProviderFacilityStatus } from "../../domain/entities/external-payment/external-payment.entity";
import { CustomError } from "../../domain/errors/custom.error";
import type { ExternalPaymentProvider } from "../../domain/ports/external-payment/external-payment-provider";
import type { ProviderAuth } from "../../domain/ports/external-payment/provider-auth";
import { providerAccessError, providerHttpError } from "../../domain/policies/external-payment/external-payment-policy";
import { logger } from "../../config/plugins/logger.plugin";

type Confirmation = Parameters<ExternalPaymentProvider["confirmPayment"]>[0];
const NOT_FOUND = Symbol("not found");

/** A request to the provider; the path is relative to its base URL. Default method: POST. */
export interface ProviderRequest {
  method?: "GET" | "POST" | "PUT" | "PATCH";
  path: string;
  /** Not sent with GET. */
  body?: unknown;
}

/** How one provider's API is spoken: request paths/bodies and response readers. */
export interface ProviderProtocol {
  quoteRequest(qr: string, parkingId: string): ProviderRequest;
  /** `parkingId` is the one sent in the request, for providers that do not echo it. */
  readQuote(body: unknown, parkingId: string): ExternalQuote;
  confirmationRequest(input: Confirmation): ProviderRequest;
  readConfirmation(body: unknown): { confirmationReference: string; maxExitAt?: number };
  /** Header the confirmation's idempotency key goes in. Default: Idempotency-Key. */
  idempotencyHeader?: string;
  /** Optional query of a confirmation by its key; a 404 answer means "not applied". */
  confirmationStatusRequest?(input: StatusQuery): ProviderRequest;
  readConfirmationStatus?(body: unknown): { confirmationReference: string };
  /** Optional query of the parking's state, used to test the connection without a ticket. */
  facilityStatusRequest?(parkingId: string): ProviderRequest;
  readFacilityStatus?(body: unknown): ProviderFacilityStatus;
}

type StatusQuery = { reference: string; idempotencyKey: string };

export interface ProviderConnection {
  baseUrl: string;
  auth: ProviderAuth;
  protocol: ProviderProtocol;
  /** Only for local servers (tests, the reference provider). Real connections require HTTPS. */
  allowLocalHttp?: boolean;
  timeoutMs?: number;
}

/**
 * HTTP client for a parking provider's API: timeouts, no redirects, retries of read-only
 * quotes, and provider errors translated to the domain. What changes per provider is only
 * the protocol (the Viggo standard or an adapter).
 */
export class HttpProviderClient implements ExternalPaymentProvider {
  constructor(
    readonly code: string,
    private readonly connection?: ProviderConnection,
    private readonly notConfiguredMessage = "Proveedor externo sin configurar",
  ) {
    if (connection) {
      const url = new URL(connection.baseUrl);
      if (url.username || url.password || url.search || url.hash ||
        (url.protocol !== "https:" && !(connection.allowLocalHttp && url.protocol === "http:" && ["127.0.0.1", "localhost"].includes(url.hostname)))) {
        throw new Error("The provider requires a trusted HTTPS base URL");
      }
    }
  }

  async resolveOrder(qr: string, parkingId: string) {
    const config = this.config();
    const request = config.protocol.quoteRequest(qr, parkingId);
    // Read-only quotation can be retried; confirmation retries belong to the durable worker.
    for (let attempt = 0; ; attempt++) {
      try { return this.parse("quote", (body) => config.protocol.readQuote(body, parkingId), await this.send(request)); }
      catch (error) {
        if (attempt >= 2 || !(error instanceof CustomError) || error.code !== "EXTERNAL_PROVIDER_UNAVAILABLE") throw error;
        await new Promise(resolve => setTimeout(resolve, 100 * 2 ** attempt));
      }
    }
  }

  async confirmPayment(input: Confirmation) {
    const config = this.config();
    return this.parse("confirmation", config.protocol.readConfirmation.bind(config.protocol), await this.send(config.protocol.confirmationRequest(input), input.idempotencyKey));
  }

  async confirmationStatus(input: StatusQuery): Promise<ConfirmationStatus> {
    const { protocol } = this.config();
    if (!protocol.confirmationStatusRequest || !protocol.readConfirmationStatus) return { state: "unsupported" };
    const body = await this.send(protocol.confirmationStatusRequest(input), undefined, true);
    if (body === NOT_FOUND) return { state: "not_applied" };
    const read = protocol.readConfirmationStatus.bind(protocol);
    return { state: "applied", ...this.parse("confirmationStatus", read, body) };
  }

  async facilityStatus(parkingId: string): Promise<ProviderFacilityStatus | null> {
    const { protocol } = this.config();
    if (!protocol.facilityStatusRequest || !protocol.readFacilityStatus) return null;
    return this.parse("facilityStatus", protocol.readFacilityStatus.bind(protocol), await this.send(protocol.facilityStatusRequest(parkingId)));
  }

  private config() {
    if (!this.connection) throw new CustomError(503, this.notConfiguredMessage, "EXTERNAL_PROVIDER_NOT_CONFIGURED");
    return this.connection;
  }

  private parse<T>(operation: "quote" | "confirmation" | "confirmationStatus" | "facilityStatus", read: (value: unknown) => T, value: unknown): T {
    try { return read(value); }
    catch (error) {
      if (error instanceof CustomError) throw error;
      if (error instanceof ZodError) {
        logger.warn("[EXTERNAL PAYMENT] Invalid provider response", {
          provider: this.code,
          operation,
          fields: error.issues.map((issue) => issue.path.join(".")).filter(Boolean),
        });
      }
      throw new CustomError(502, "Respuesta invalida del proveedor", "INVALID_EXTERNAL_RESPONSE");
    }
  }

  private async send(request: ProviderRequest, idempotencyKey?: string, notFoundIsAnswer = false): Promise<unknown> {
    const config = this.config();
    // A trailing slash keeps the base path: "https://x/viggo" + "v1/quotes" -> "https://x/viggo/v1/quotes".
    const base = new URL(config.baseUrl.endsWith("/") ? config.baseUrl : `${config.baseUrl}/`);
    const url = new URL(request.path, base);
    // Confined to the configured API: same origin and under its base path.
    if (url.origin !== base.origin || !url.pathname.startsWith(base.pathname) || url.username || url.password) {
      throw new Error("Invalid provider endpoint");
    }
    const method = request.method ?? "POST";
    for (let authAttempt = 0; authAttempt < 2; authAttempt++) {
      try {
        const response = await fetch(url, {
          method, redirect: "error", signal: AbortSignal.timeout(config.timeoutMs ?? 8000),
          headers: {
            ...await config.auth.headers(),
            ...(method === "GET" ? {} : { "Content-Type": "application/json" }),
            "X-Viggo-Request-Id": randomUUID(),
            ...(idempotencyKey ? { [config.protocol.idempotencyHeader || "Idempotency-Key"]: idempotencyKey } : {}),
          },
          ...(method === "GET" ? {} : { body: JSON.stringify(request.body ?? {}) }),
        });
        if (notFoundIsAnswer && response.status === 404) return NOT_FOUND;
        let body: unknown;
        try { body = await response.json(); }
        catch {
          const httpError = providerHttpError(response.status);
          if (httpError) throw httpError;
          throw new CustomError(502, "Respuesta invalida del proveedor", "INVALID_EXTERNAL_RESPONSE");
        }
        const providerError = body && typeof body === "object" && !Array.isArray(body) &&
          "error" in body && body.error && typeof body.error === "object" && !Array.isArray(body.error)
          ? body.error as Record<string, unknown> : undefined;
        const providerCode = String(providerError?.code ?? "");
        if (response.status === 401 && providerCode === "INVALID_TOKEN" && authAttempt === 0 && config.auth.invalidate) {
          config.auth.invalidate();
          continue;
        }
        if (!response.ok) throw this.providerError(response.status, providerCode, providerError?.details);
        return body;
      } catch (error) {
        if (error instanceof CustomError) throw error;
        throw new CustomError(503, "Proveedor externo no disponible", "EXTERNAL_PROVIDER_UNAVAILABLE");
      }
    }
    throw new CustomError(503, "Proveedor externo no disponible", "EXTERNAL_PROVIDER_UNAVAILABLE");
  }

  private providerError(status: number, code: string, providerDetails?: unknown) {
    let details: { maxExitAt: number } | undefined;
    if (code === "TICKET_ALREADY_PAID" && providerDetails && typeof providerDetails === "object" && !Array.isArray(providerDetails)) {
      const source = (providerDetails as Record<string, unknown>).maxExitAt;
      if (typeof source === "string") {
        const parsed = Date.parse(source.replace(/(\.\d{3})\d+(?=[+-]\d{2}:\d{2}$)/, "$1"));
        if (Number.isFinite(parsed)) details = { maxExitAt: parsed };
      }
    }
    const accessError = status < 500 && status !== 429 ? providerAccessError(code) : null;
    if (accessError) return accessError;
    if (["TICKET_ALREADY_PAID", "TICKET_CLOSED", "QUOTE_ALREADY_PAID", "DUPLICATE_PAYMENT_REFERENCE",
      "AMOUNT_MISMATCH", "PAID_AT_OUT_OF_RANGE"].includes(code)) {
      return new CustomError(409, "El proveedor rechazo la operacion", code, details);
    }
    if (code === "TICKET_NOT_FOUND" || code === "QUOTE_NOT_FOUND") {
      return new CustomError(409, "Ticket externo inexistente o expirado", code);
    }
    return providerHttpError(status) ?? new CustomError(502, "Solicitud rechazada por el proveedor", code || "EXTERNAL_PROVIDER_REJECTED");
  }
}
