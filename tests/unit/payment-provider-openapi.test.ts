import type { Request, Response } from "express";
import { describe, expect, it, vi } from "vitest";
import {
  CreatePaymentProviderInputSchema,
  CreatePaymentProviderMultipartSchema,
  CreatePaymentProviderSchema,
  UpdatePaymentProviderInputSchema,
  UpdatePaymentProviderSchema,
  ProviderApiMappingSchema,
} from "../../src/domain/dtos/parking/payment-provider.dto";
import { normalizeProviderBody } from "../../src/presentation/middlewares/provider-body.middleware";
import { buildOpenApiDocument } from "../../src/presentation/openapi/document";
import {
  paymentProviderDocs,
  PaymentProviderResponseSchema,
  ProviderConnectionInputSchema,
  ProviderConnectionResponseSchema,
} from "../../src/presentation/routes/parking/payment-provider.openapi";

const mapping = {
  quote: {
    method: "GET", path: "tickets/{qr}",
    response: { reference: "id", ticket: "ticket", amount: "amount", amountUnit: "centavos", expiresFormat: "fixedMinutes", expiresMinutes: 10 },
  },
  confirm: { method: "POST", path: "confirmations", body: { reference: "{reference}" }, response: { confirmationReference: "id" } },
  confirmStatus: { method: "GET", path: "confirmations/{idempotencyKey}", response: { confirmationReference: "id" } },
};
const provider = {
  id: "p", nombre: "Proveedor", logo: "", integration: "standard", adapter: "", baseUrl: "https://example.test",
  hasCredential: true, active: false, timeoutMs: 8000, authHeader: "", apiMapping: null, verifiedAt: null,
};
const quote = {
  reference: "r", ticket: "t", parking: { id: "p", name: "Parking" }, amountMinor: 12550, currency: "MXN",
  expiresAt: "2027-01-01T00:00:00.000Z", status: "payable",
};

describe("OpenAPI de proveedores de pago", () => {
  it("registra cinco operaciones y conserva los niveles de acceso", () => {
    const paths = buildOpenApiDocument([paymentProviderDocs]).paths ?? {};
    expect(Object.keys(paths)).toHaveLength(3);
    expect(Object.values(paths).reduce((total, path) => total + Object.keys(path ?? {}).length, 0)).toBe(5);
    expect(paths["/api/payment-providers"]?.get).toMatchObject({ "x-access": { auth: "session", apps: ["ADMIN_WEB"], roles: "any", modules: [] } });
    expect(paths["/api/payment-providers"]?.post).toMatchObject({ "x-access": { roles: ["ADMIN_ROLE", "SUPER_ROLE"] } });
    expect(paths["/api/payment-providers/{id}"]?.delete).toMatchObject({ "x-access": { roles: ["SUPER_ROLE"] } });
  });
  it("publica JSON y multipart para crear y actualizar", () => {
    const paths = buildOpenApiDocument([paymentProviderDocs]).paths ?? {};
    const content = { content: { "application/json": expect.any(Object), "multipart/form-data": expect.any(Object) } };
    expect(paths["/api/payment-providers"]?.post?.requestBody).toMatchObject(content);
    expect(paths["/api/payment-providers/{id}"]?.patch?.requestBody).toMatchObject(content);
  });
  it("reutiliza las normalizaciones del DTO de creación", () => {
    const input = { nombre: " Proveedor ", integration: "adapter", credential: " prueba ", apiMapping: mapping, active: false, timeoutMs: 2500 };
    const http = CreatePaymentProviderInputSchema.parse(input);
    expect(CreatePaymentProviderSchema.parse(http)).toEqual(CreatePaymentProviderSchema.parse(input));
    expect(CreatePaymentProviderSchema.parse(http)).toMatchObject({ nombre: "Proveedor", credential: "prueba", active: false, timeoutMs: 2500 });
  });
  it("conserva el logo generado por multer y convierte los textos multipart", () => {
    const input = { nombre: "Proveedor", active: "false", timeoutMs: "2500", apiMapping: JSON.stringify(mapping) };
    const body = CreatePaymentProviderMultipartSchema.parse(input);
    const req = { body, file: { filename: "provider-prueba.png" } } as unknown as Request;
    const next = vi.fn();
    normalizeProviderBody(req, {} as Response, next);
    expect(next).toHaveBeenCalledOnce();
    expect(CreatePaymentProviderSchema.parse(req.body)).toMatchObject({
      logo: "/uploads/providers/provider-prueba.png", active: false, timeoutMs: 2500, apiMapping: mapping,
    });
  });
  it("conserva la actualización parcial y el borrado del mapeo", () => {
    const input = { credential: "", apiMapping: "null", active: "true" };
    expect(UpdatePaymentProviderSchema.parse(UpdatePaymentProviderInputSchema.parse(input))).toEqual({ apiMapping: null, active: true });
    expect(UpdatePaymentProviderInputSchema.safeParse({ apiMapping: "{" }).success).toBe(false);
  });
  it("publica los campos del catálogo pero rechaza las credenciales", () => {
    expect(PaymentProviderResponseSchema.parse(provider)).toEqual(provider);
    expect(PaymentProviderResponseSchema.safeParse({ ...provider, credential: "prueba" }).success).toBe(false);
    expect(PaymentProviderResponseSchema.safeParse({ ...provider, credentialEncrypted: "prueba" }).success).toBe(false);
    expect(PaymentProviderResponseSchema.safeParse({ ...provider, integration: "adapter", apiMapping: mapping }).success).toBe(true);
    expect(ProviderApiMappingSchema.safeParse({ ...mapping, confirm: {} }).success).toBe(false);
  });
  it("distingue una cotización correcta de un fallo de conexión con HTTP 200", () => {
    const success = { ok: true, quote, warnings: [], durationMs: 20 };
    const failure = { ok: false, error: "No disponible", code: "INVALID_EXTERNAL_QUOTE", durationMs: 20 };
    expect(ProviderConnectionResponseSchema.parse(success)).toEqual(success);
    expect(ProviderConnectionResponseSchema.parse(failure)).toEqual(failure);
    expect(ProviderConnectionResponseSchema.safeParse({ ...failure, quote }).success).toBe(false);
    expect(ProviderConnectionResponseSchema.safeParse({ ok: true, quote, durationMs: 20 }).success).toBe(false);
    expect(ProviderConnectionInputSchema.safeParse({ qr: " ", parkingId: "p" }).success).toBe(false);
    expect(ProviderConnectionInputSchema.safeParse({ parkingId: "p" }).success).toBe(true);
  });
  it("acepta la prueba por estado del estacionamiento, con o sin cotización", () => {
    const facility = { name: "Centro", timezone: "America/Mexico_City", currency: "MXN", status: "online", serverTime: "2026-10-26T18:30:00.000Z" };
    const onlyFacility = { ok: true, facility, warnings: [], durationMs: 20 };
    expect(ProviderConnectionResponseSchema.parse(onlyFacility)).toEqual(onlyFacility);
    expect(ProviderConnectionResponseSchema.parse({ ...onlyFacility, quote })).toEqual({ ...onlyFacility, quote });
    expect(ProviderConnectionResponseSchema.safeParse({ ...onlyFacility, facility: { ...facility, status: "offline" } }).success).toBe(false);
    expect(ProviderConnectionResponseSchema.safeParse({ ...onlyFacility, facility: { ...facility, id: "x" } }).success).toBe(false);
  });
  it("documenta el límite de pruebas y los errores propios", () => {
    const paths = buildOpenApiDocument([paymentProviderDocs]).paths ?? {};
    const responses = paths["/api/payment-providers/{id}/test"]?.post?.responses;
    expect(responses?.[200]).toBeDefined();
    expect(responses?.[429]).toMatchObject({ headers: { "Retry-After": expect.any(Object) } });
    expect(responses?.[503]).toBeDefined();
    expect(paths["/api/payment-providers/{id}"]?.patch?.responses?.[409]).toBeDefined();
  });
});
