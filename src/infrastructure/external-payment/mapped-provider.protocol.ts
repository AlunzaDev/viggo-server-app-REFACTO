import type { ExternalQuote } from "../../domain/entities/external-payment/external-payment.entity";
import type { ProviderApiMapping } from "../../domain/entities/parking/provider-api-mapping";
import { CustomError } from "../../domain/errors/custom.error";
import type { ProviderProtocol } from "./http-provider.client";
import { toMinorUnits } from "../../domain/policies/external-payment/external-payment-policy";
import { mappedNumberSchema, mappedTextSchema } from "./standard-provider.schemas";
import { ZodError, type ZodType } from "zod";

type Variables = Record<string, string | number>;

const VARIABLE = /\{([^{}]*)\}/g;

/** Path with URL-encoded variables; a value that would be a "." or ".." segment is refused. */
const fillPath = (template: string, variables: Variables, invalid: () => Error) =>
  template.replace(VARIABLE, (_, name: string) => {
    const value = String(variables[name]);
    if (value === "." || value === "..") throw invalid();
    return encodeURIComponent(value);
  });

/** JSON with variables: "{amount}" alone keeps its type, inside text it is interpolated. */
const fillBody = (template: unknown, variables: Variables): unknown => {
  if (typeof template === "string") {
    const exact = /^\{([^{}]*)\}$/.exec(template);
    if (exact) return variables[exact[1]];
    return template.replace(VARIABLE, (_, name: string) => String(variables[name]));
  }
  if (Array.isArray(template)) return template.map((item) => fillBody(item, variables));
  if (template && typeof template === "object") {
    return Object.fromEntries(Object.entries(template).map(([key, value]) => [fillBody(key, variables) as string, fillBody(value, variables)]));
  }
  return template;
};

/** Value at "a.b.0.c" (own properties only). */
const read = (value: unknown, path: string): unknown =>
  path.split(".").reduce<unknown>((current, segment) =>
    current !== null && typeof current === "object" && Object.hasOwn(current, segment)
      ? (current as Record<string, unknown>)[segment]
      : undefined, value);

/** Text or numeric ids, as text. Readers throw on anything else: the client answers "invalid response". */
const parseField = <T>(schema: ZodType<T>, value: unknown, path: string): T => {
  try {
    return schema.parse(value);
  } catch (error) {
    if (error instanceof ZodError) {
      throw new ZodError(error.issues.map((issue) => ({ ...issue, path: [path, ...issue.path] })));
    }
    throw error;
  }
};
const text = (value: unknown, path = "value") => parseField(mappedTextSchema, value, path);
const number = (value: unknown, path = "value") => parseField(mappedNumberSchema, value, path);

const statusQuery = (status: NonNullable<ProviderApiMapping["confirmStatus"]>): Pick<ProviderProtocol, "confirmationStatusRequest" | "readConfirmationStatus"> => ({
  confirmationStatusRequest({ reference, idempotencyKey }) {
    const variables = { reference, idempotencyKey };
    return {
      method: status.method,
      path: fillPath(status.path, variables, () =>
        new CustomError(502, "Referencia del proveedor no valida para su API", "EXTERNAL_PROVIDER_REJECTED")),
      ...(status.method === "POST" ? { body: fillBody(status.body ?? {}, variables) } : {}),
    };
  },
  readConfirmationStatus: (body) => ({
    confirmationReference: text(read(body, status.response.confirmationReference), status.response.confirmationReference),
  }),
});

/**
 * Generic adapter: speaks a provider's own API from its mapping (configured in the catalog).
 * Amount and currency limits are still enforced by the payment service, as for the standard.
 */
export const mappedProviderProtocol = (mapping: ProviderApiMapping, now: () => number = Date.now): ProviderProtocol => {
  const { quote, confirm } = mapping;
  const answer = quote.response;
  const amountOf = (minor: number) => (answer.amountUnit === "centavos" ? minor : Number((minor / 100).toFixed(2)));

  return {
    idempotencyHeader: confirm.idempotencyHeader || undefined,

    quoteRequest(qr, parkingId) {
      const variables = { qr, parkingId };
      return {
        method: quote.method,
        path: fillPath(quote.path, variables, () => CustomError.badRequest("QR invalido")),
        ...(quote.method === "POST" ? { body: fillBody(quote.body ?? {}, variables) } : {}),
      };
    },

    readQuote(body, requestedParkingId): ExternalQuote {
      const field = (path: string) => read(body, path);
      const expiresAt = (() => {
        const value = answer.expiresAt ? field(answer.expiresAt) : undefined;
        switch (answer.expiresFormat) {
          case "iso": { const time = Date.parse(text(value, answer.expiresAt || "expiresAt")); if (!Number.isFinite(time)) throw new Error("Invalid date"); return time; }
          case "unixSeconds": return number(value, answer.expiresAt || "expiresAt") * 1000;
          case "unixMilliseconds": return number(value, answer.expiresAt || "expiresAt");
          case "secondsLeft": return now() + number(value, answer.expiresAt || "expiresAt") * 1000;
          case "fixedMinutes": return now() + (answer.expiresMinutes ?? 0) * 60_000;
          default: throw new Error("Unknown expiration format");
        }
      })();
      let status: ExternalQuote["status"] = "payable";
      if (answer.status) {
        const value = text(field(answer.status), answer.status);
        const translated = answer.statusValues && Object.hasOwn(answer.statusValues, value) ? answer.statusValues[value] : undefined;
        if (!translated) throw new Error("Unknown status");
        status = translated;
      }
      const parkingId = answer.parkingId ? text(field(answer.parkingId), answer.parkingId) : requestedParkingId;
      return {
        reference: text(field(answer.reference), answer.reference),
        ticket: text(field(answer.ticket), answer.ticket),
        parking: {
          id: parkingId,
          name: answer.parkingName ? text(field(answer.parkingName), answer.parkingName) : parkingId,
        },
        amountMinor: toMinorUnits(field(answer.amount), answer.amountUnit),
        currency: (answer.currency ? text(field(answer.currency), answer.currency) : answer.fixedCurrency || "MXN").toUpperCase(),
        expiresAt: Math.trunc(expiresAt),
        status,
      };
    },

    confirmationRequest({ reference, paymentReference, amountMinor, currency, idempotencyKey }) {
      const variables = { reference, paymentReference, amount: amountOf(amountMinor), amountMinor, currency, idempotencyKey };
      return {
        method: confirm.method,
        // A reference that cannot go in the path is a final answer: the order goes to review.
        path: fillPath(confirm.path, variables, () =>
          new CustomError(502, "Referencia del proveedor no valida para su API", "EXTERNAL_PROVIDER_REJECTED")),
        body: fillBody(confirm.body ?? {}, variables),
      };
    },

    readConfirmation: (body) => ({
      confirmationReference: text(read(body, confirm.response.confirmationReference), confirm.response.confirmationReference),
    }),

    ...(mapping.confirmStatus ? statusQuery(mapping.confirmStatus) : {}),
  };
};
