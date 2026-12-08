import { afterEach, describe, expect, it, vi } from "vitest";
import { SeguripassAuth } from "../../src/infrastructure/external-payment/seguripass.auth";
import { seguripassProtocol } from "../../src/infrastructure/external-payment/seguripass.protocol";

const quote = {
  view: "payable", quoteId: "q_7f3a9c2e5b1d4e8a", folio: "Q-000105", version: 3, status: "active",
  createdAt: "2026-10-12T16:59:38.0000000-06:00", versionCreatedAt: "2026-10-12T16:59:38.0000000-06:00",
  expiresAt: "2026-10-12T17:09:38.0000000-06:00", currency: { code: "MXN", exponent: 2 },
  groups: [{ groupId: "grp_1", groupName: "Estacionamiento Centro", type: "parkingTicket",
    document: { id: "tkt_1", barCode: "01349134014923488702734288", description: "Ticket" },
    totals: { amountDueMinor: 35545 } }], totals: { amountDueMinor: 35545 },
};

afterEach(() => vi.restoreAllMocks());

describe("Seguripass Parking Payment API v1.1.0.0", () => {
  it("cotiza con barCode y conserva quoteId, version y facility para registrar el pago", () => {
    expect(seguripassProtocol.quoteRequest("0134", "facility-1")).toEqual({
      method: "POST", path: "facilities/facility-1/parking-quotes", body: { barCode: "0134" },
    });
    const normalized = seguripassProtocol.readQuote(quote, "facility-1");
    expect(normalized).toMatchObject({ ticket: "01349134014923488702734288", amountMinor: 35545, currency: "MXN",
      parking: { id: "facility-1", name: "Estacionamiento Centro" }, status: "payable" });

    const request = seguripassProtocol.confirmationRequest({
      reference: normalized.reference, paymentReference: "pi_123", amountMinor: 35545, currency: "MXN",
      idempotencyKey: "external-confirm:order", paidAt: Date.parse("2026-10-12T23:02:10.123Z"), parkingId: "facility-1",
    });
    expect(request).toEqual({
      method: "POST", path: "facilities/facility-1/quotes/q_7f3a9c2e5b1d4e8a/payments",
      body: { quoteVersion: 3, paidAt: "2026-10-12T23:02:10.1230000+00:00",
        amount: { currency: { code: "MXN" }, totalMinor: 35545 }, method: "card", paymentReference: "pi_123" },
    });
  });

  it("acepta sólo liquidación completa y manda los abonos parciales a revisión", () => {
    expect(seguripassProtocol.readConfirmation({ paymentId: "pay_1", status: "completed", settlement: "full", balanceDueMinor: 0,
      groups: [{ maxExitAt: "2026-10-12T17:12:11.4830000-06:00" }] }))
      .toEqual({ confirmationReference: "pay_1", maxExitAt: Date.parse("2026-10-12T23:12:11.483Z") });
    expect(() => seguripassProtocol.readConfirmation({ paymentId: "pay_2", status: "completed", settlement: "partial", balanceDueMinor: 696 }))
      .toThrowError(expect.objectContaining({ code: "EXTERNAL_PROVIDER_PARTIAL_PAYMENT" }));
  });

  it("pide client_credentials por facility, reutiliza el token y lo renueva al invalidarlo", async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ tokenType: "Bearer", accessToken: "token-1", expiresIn: 1800 }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ tokenType: "Bearer", accessToken: "token-2", expiresIn: 1800 }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    const auth = new SeguripassAuth(JSON.stringify({ clientId: "client", clientSecret: "secret", clientLocationId: "LOC-1", terminalId: "APP-1" }),
      "https://seguripass.example/v1/", "facility-1");

    expect(await auth.headers()).toEqual({ Authorization: "Bearer token-1" });
    expect(await auth.headers()).toEqual({ Authorization: "Bearer token-1" });
    auth.invalidate();
    expect(await auth.headers()).toEqual({ Authorization: "Bearer token-2" });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).toEqual({
      grantType: "client_credentials", clientId: "client", clientSecret: "secret",
      clientLocationId: "LOC-1", facilityId: "facility-1", terminalId: "APP-1",
    });
  });
});
