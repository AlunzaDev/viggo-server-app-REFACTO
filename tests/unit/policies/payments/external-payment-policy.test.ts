import { describe, expect, it } from "vitest";
import { CustomError } from "../../../../src/domain/errors/custom.error";
import type { ExternalIntent, ExternalOrder, ExternalQuote } from "../../../../src/domain/external-payments/external-payment";
import { assertOwner, invalidQuoteReason, isFinalConfirmationError, validText, validateIntent } from "../../../../src/domain/policies/payments/external-payment-policy";

const quote = (overrides: Partial<ExternalQuote> = {}): ExternalQuote => ({
  reference: "ref", ticket: "ticket", parking: { id: "parking", name: "Parking" },
  amountMinor: 1000, currency: "MXN", expiresAt: 2000, status: "payable", ...overrides,
});
const order: ExternalOrder = {
  id: "order", provider: "provider", reference: "ref", userId: "user", proyectoId: null,
  ticket: "ticket", parkingId: "parking", parkingName: "Parking", amountMinor: 1000,
  currency: "MXN", expiresAt: 2000, status: "quoted", stripePaymentIntentId: null,
  intentStartedAt: null, attempts: 0, confirmationReference: "",
};
const intent: ExternalIntent = {
  id: "intent", clientSecret: null, status: "succeeded", amountMinor: 1000,
  currency: "mxn", orderId: "order", userId: "user",
};

describe("invalidQuoteReason", () => {
  it("acepta una cotización válida", () => {
    expect(invalidQuoteReason(quote())).toBeNull();
  });
  it("rechaza cotizaciones ausentes", () => {
    for (const value of [null, undefined]) expect(invalidQuoteReason(value)).toBe("Faltan la referencia, el ticket o el estacionamiento");
  });
  it("rechaza referencias, tickets y estacionamientos inválidos", () => {
    for (const value of [quote({ reference: " " }), quote({ ticket: "" }), quote({ parking: { id: "", name: "Parking" } }), quote({ parking: { id: "parking", name: " " } }), quote({ reference: "x".repeat(257) })]) {
      expect(invalidQuoteReason(value)).toBe("Faltan la referencia, el ticket o el estacionamiento");
    }
  });
  it("acepta ambos límites monetarios", () => {
    for (const amountMinor of [1000, 99_999_999]) expect(invalidQuoteReason(quote({ amountMinor }))).toBeNull();
  });
  it("rechaza montos fuera de rango o no enteros", () => {
    for (const amountMinor of [999, 100_000_000, 1000.5, NaN, Infinity]) expect(invalidQuoteReason(quote({ amountMinor }))).toBe("El monto debe estar entre $10.00 y $999,999.99");
  });
  it("exige MXN en mayúsculas", () => {
    for (const currency of ["USD", "mxn"]) expect(invalidQuoteReason(quote({ currency }))).toBe("La moneda debe ser MXN");
  });
  it("rechaza vigencias no enteras o superiores al límite", () => {
    for (const expiresAt of [NaN, Infinity, 1.5, 8.64e15 + 1]) expect(invalidQuoteReason(quote({ expiresAt }))).toBe("La vigencia no es una fecha valida");
  });
  it("acepta vigencias negativas, cero y el límite superior", () => {
    for (const expiresAt of [-1, 0, 8.64e15]) expect(invalidQuoteReason(quote({ expiresAt }))).toBeNull();
  });
  it("no evalúa el estado de pago de la cotización", () => {
    expect(invalidQuoteReason(quote({ status: "paid" }))).toBeNull();
    expect(invalidQuoteReason(quote({ status: "expired" }))).toBeNull();
  });
  it("prioriza los campos obligatorios antes del monto, moneda y vigencia", () => {
    expect(invalidQuoteReason(quote({ ticket: "", amountMinor: 0, currency: "USD", expiresAt: NaN }))).toBe("Faltan la referencia, el ticket o el estacionamiento");
    expect(invalidQuoteReason(quote({ amountMinor: 0, currency: "USD", expiresAt: NaN }))).toBe("El monto debe estar entre $10.00 y $999,999.99");
    expect(invalidQuoteReason(quote({ currency: "USD", expiresAt: NaN }))).toBe("La moneda debe ser MXN");
  });
});

describe("validText", () => {
  it("acepta texto no vacío de hasta 256 caracteres", () => {
    expect(validText(" x ")).toBe(true);
    expect(validText("x".repeat(256))).toBe(true);
  });
  it("rechaza otros tipos, espacios y longitud excesiva sin recortar", () => {
    for (const value of [null, undefined, 1, {}, "", " \t", " " + "x".repeat(256)]) expect(validText(value)).toBe(false);
  });
});

describe("isFinalConfirmationError", () => {
  it("clasifica conflictos como definitivos", () => {
    expect(isFinalConfirmationError(CustomError.conflict("conflict"))).toBe(true);
  });
  it("clasifica el código de rechazo del proveedor como definitivo", () => {
    expect(isFinalConfirmationError(new CustomError(502, "rejected", "EXTERNAL_PROVIDER_REJECTED"))).toBe(true);
  });
  it("no clasifica otros errores ni objetos similares como definitivos", () => {
    for (const error of [new CustomError(503, "unavailable"), new Error("timeout"), { statusCode: 409 }, null]) expect(isFinalConfirmationError(error)).toBe(false);
  });
});

describe("validateIntent", () => {
  const mismatch = { name: "CustomError", statusCode: 409, code: "EXTERNAL_PAYMENT_MISMATCH", message: "El pago no corresponde a la orden" };
  it("acepta una intención compatible con moneda en minúsculas", () => {
    expect(() => validateIntent(order, intent)).not.toThrow();
  });
  it("rechaza diferencias de orden, usuario, monto o moneda", () => {
    const overrides: Partial<ExternalIntent>[] = [{ orderId: "other" }, { userId: "other" }, { amountMinor: 1001 }, { currency: "USD" }];
    for (const override of overrides) expect(() => validateIntent(order, { ...intent, ...override })).toThrow(expect.objectContaining(mismatch));
  });
  it("acepta una intención ya vinculada si coincide el identificador", () => {
    expect(() => validateIntent({ ...order, stripePaymentIntentId: intent.id }, intent)).not.toThrow();
  });
  it("rechaza una intención distinta de la vinculada", () => {
    expect(() => validateIntent({ ...order, stripePaymentIntentId: "other" }, intent)).toThrow(expect.objectContaining(mismatch));
  });
  it("no valida el estado de la intención", () => {
    expect(() => validateIntent(order, { ...intent, status: "canceled" })).not.toThrow();
  });
});

describe("assertOwner", () => {
  it("acepta al propietario", () => {
    expect(() => assertOwner(order, "user")).not.toThrow();
  });
  it("oculta la existencia de la orden a otro usuario", () => {
    expect(() => assertOwner(order, "other")).toThrow(expect.objectContaining({ name: "CustomError", statusCode: 404, code: "NOT_FOUND", message: "Orden externa no encontrada" }));
  });
});
