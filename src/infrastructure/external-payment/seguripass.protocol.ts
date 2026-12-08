import { CustomError } from "../../domain/errors/custom.error";
import type { ExternalQuote, ProviderFacilityStatus } from "../../domain/entities/external-payment/external-payment.entity";
import type { ProviderProtocol } from "./http-provider.client";

interface ReferenceEnvelope { quoteId: string; version: number; facilityId: string }

const record = (value: unknown): Record<string, unknown> => {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("Invalid object");
  return value as Record<string, unknown>;
};
const text = (value: unknown) => {
  if (typeof value !== "string" || !value.trim()) throw new Error("Invalid text");
  return value.trim();
};
const integer = (value: unknown) => {
  if (!Number.isSafeInteger(value)) throw new Error("Invalid integer");
  return value as number;
};
const encodeReference = (value: ReferenceEnvelope) => Buffer.from(JSON.stringify(value)).toString("base64url");
const decodeReference = (value: string): ReferenceEnvelope => {
  try {
    const parsed = record(JSON.parse(Buffer.from(value, "base64url").toString("utf8")));
    return { quoteId: text(parsed.quoteId), version: integer(parsed.version), facilityId: text(parsed.facilityId) };
  } catch { throw new CustomError(502, "Referencia Seguripass invalida", "EXTERNAL_PROVIDER_REJECTED"); }
};
const providerDate = (milliseconds: number) => {
  if (!Number.isSafeInteger(milliseconds) || milliseconds <= 0) throw new CustomError(409, "Hora de cobro invalida", "EXTERNAL_PROVIDER_REJECTED");
  return new Date(milliseconds).toISOString().replace("Z", "0000+00:00");
};
const providerTimestamp = (value: unknown) => {
  const source = text(value);
  const normalized = source.replace(/(\.\d{3})\d+(?=[+-]\d{2}:\d{2}$)/, "$1");
  const parsed = Date.parse(normalized);
  if (!Number.isFinite(parsed)) throw new Error("Invalid provider date");
  return parsed;
};

/** Parking Payment API v1.1.0.0 (2026-11-25). */
export const seguripassProtocol: ProviderProtocol = {
  quoteRequest(barCode, facilityId) {
    return { method: "POST", path: `facilities/${encodeURIComponent(facilityId)}/parking-quotes`, body: { barCode } };
  },

  readQuote(body, facilityId): ExternalQuote {
    const root = record(body);
    const currency = record(root.currency);
    const totals = record(root.totals);
    const groups = root.groups;
    if (root.view !== "payable" || root.status !== "active" || !Array.isArray(groups) || groups.length !== 1) throw new Error("Invalid quote");
    const group = record(groups[0]);
    const document = record(group.document);
    if (group.type !== "parkingTicket" || currency.exponent !== 2) throw new Error("Invalid quote");
    const quoteId = text(root.quoteId);
    const version = integer(root.version);
    const expiresAt = Date.parse(text(root.expiresAt));
    if (!Number.isFinite(expiresAt)) throw new Error("Invalid expiration");
    return {
      reference: encodeReference({ quoteId, version, facilityId }),
      ticket: text(document.barCode),
      parking: { id: facilityId, name: text(group.groupName) },
      amountMinor: integer(totals.amountDueMinor),
      currency: text(currency.code).toUpperCase(),
      expiresAt,
      status: "payable",
    };
  },

  confirmationRequest(input) {
    const reference = decodeReference(input.reference);
    if (input.parkingId && input.parkingId !== reference.facilityId) throw new CustomError(409, "Facility de pago inconsistente", "EXTERNAL_PROVIDER_REJECTED");
    return {
      method: "POST",
      path: `facilities/${encodeURIComponent(reference.facilityId)}/quotes/${encodeURIComponent(reference.quoteId)}/payments`,
      body: {
        quoteVersion: reference.version,
        paidAt: providerDate(input.paidAt ?? 0),
        amount: { currency: { code: input.currency }, totalMinor: input.amountMinor },
        method: "card",
        paymentReference: input.paymentReference,
      },
    };
  },

  facilityStatusRequest(facilityId) {
    return { method: "GET", path: `facilities/${encodeURIComponent(facilityId)}/status` };
  },

  readFacilityStatus(body): ProviderFacilityStatus {
    const root = record(body);
    const facility = record(root.facility);
    const status = root.status;
    if (status !== "online" && status !== "degraded" && status !== "maintenance") throw new Error("Invalid facility status");
    return {
      name: text(facility.name),
      timezone: text(facility.timezone),
      currency: text(facility.currency).toUpperCase(),
      status,
      serverTime: providerTimestamp(root.serverTime),
    };
  },

  readConfirmation(body) {
    const root = record(body);
    const balance = integer(root.balanceDueMinor);
    if (root.status !== "completed") throw new Error("Invalid payment status");
    if (root.settlement !== "full" || balance !== 0) {
      throw new CustomError(409, "Seguripass registro el cobro como abono parcial", "EXTERNAL_PROVIDER_PARTIAL_PAYMENT");
    }
    const groups = root.groups;
    let maxExitAt: number | undefined;
    if (Array.isArray(groups) && groups.length > 0) {
      const value = record(groups[0]).maxExitAt;
      if (value !== undefined) maxExitAt = providerTimestamp(value);
    }
    return { confirmationReference: text(root.paymentId), ...(maxExitAt !== undefined ? { maxExitAt } : {}) };
  },
};
