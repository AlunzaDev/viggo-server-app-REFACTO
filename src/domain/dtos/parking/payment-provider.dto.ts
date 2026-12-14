import {
  PAYMENT_PROVIDER_INTEGRATIONS, PROVIDER_TIMEOUT_RANGE_MS, type PaymentProviderInput, type PaymentProviderIntegration,
} from "../../entities/parking/payment-provider.entity";
import { AMOUNT_UNITS, EXPIRES_FORMATS, QUOTE_STATUSES } from "../../entities/parking/provider-api-mapping";
import { expectedUpdatedAt, expectedUpdatedAtInput, z, requiredText } from "../shared/zod";
import { trimmedText } from "./parking-fields";

const active = z.unknown().optional().transform((value) =>
  typeof value === "boolean" ? value : value === "true" ? true : value === "false" ? false : undefined);
const timeoutMs = z.unknown().optional().transform((value) => {
  if (value === undefined || value === "") return undefined;
  const number = Number(value);
  return Number.isFinite(number) ? Math.trunc(number) : Number.NaN;
});
const apiMapping = z.unknown().optional().transform((value, ctx): PaymentProviderInput["apiMapping"] => {
  if (value === undefined) return undefined;
  if (value === "" || value === null || value === "null") return null;
  if (typeof value !== "string") return value as PaymentProviderInput["apiMapping"];
  try { return JSON.parse(value) as PaymentProviderInput["apiMapping"]; }
  catch {
    ctx.addIssue({ code: "custom", message: "'apiMapping' debe ser JSON valido" });
    return z.NEVER;
  }
});

const fields = {
  apiMapping,
  logo: trimmedText,
  integration: trimmedText.transform((value) => value as PaymentProviderIntegration | undefined),
  adapter: trimmedText,
  baseUrl: trimmedText,
  credential: trimmedText.transform((value) => value || undefined),
  active,
  timeoutMs,
  authHeader: trimmedText,
};

export const CreatePaymentProviderSchema = z.object({
  nombre: requiredText("'nombre' es requerido"),
  ...fields,
}, { error: "'nombre' es requerido" }).transform((body) => ({
  nombre: body.nombre,
  logo: body.logo,
  integration: body.integration || "viggo" as const,
  adapter: body.adapter ?? "",
  baseUrl: body.baseUrl ?? "",
  credential: body.credential,
  active: body.active ?? true,
  timeoutMs: body.timeoutMs ?? PROVIDER_TIMEOUT_RANGE_MS.default,
  authHeader: body.authHeader ?? "",
  apiMapping: body.apiMapping ?? null,
}));

export const UpdatePaymentProviderSchema = z.object({
  nombre: trimmedText.refine((value) => value === undefined || value.length > 0, "'nombre' no puede estar vacío"),
  ...fields,
  expectedUpdatedAt,
}, { error: "Datos inválidos" }).transform(({ expectedUpdatedAt: expected, ...body }) => ({
  ...Object.fromEntries(Object.entries(body).filter(([, value]) => value !== undefined)) as Partial<PaymentProviderInput>,
  expectedUpdatedAt: expected,
}));

export type CreatePaymentProviderDto = z.infer<typeof CreatePaymentProviderSchema>;
export type UpdatePaymentProviderDto = z.infer<typeof UpdatePaymentProviderSchema>;


const confirmationResponse = z.looseObject({ confirmationReference: z.string() });
export const ProviderApiMappingSchema = z.looseObject({
  quote: z.looseObject({
    method: z.enum(["GET", "POST"]),
    path: z.string(),
    body: z.unknown().optional(),
    response: z.looseObject({
      reference: z.string(),
      ticket: z.string(),
      parkingId: z.string().optional(),
      parkingName: z.string().optional(),
      amount: z.string(),
      amountUnit: z.enum(AMOUNT_UNITS),
      currency: z.string().optional(),
      fixedCurrency: z.string().optional(),
      expiresAt: z.string().optional(),
      expiresFormat: z.enum(EXPIRES_FORMATS),
      expiresMinutes: z.number().optional(),
      status: z.string().optional(),
      statusValues: z.record(z.string(), z.enum(QUOTE_STATUSES)).optional(),
    }),
  }),
  confirm: z.looseObject({
    method: z.enum(["POST", "PUT", "PATCH"]),
    path: z.string(),
    body: z.unknown().optional(),
    idempotencyHeader: z.string().optional(),
    response: confirmationResponse,
  }),
  confirmStatus: z.looseObject({
    method: z.enum(["GET", "POST"]),
    path: z.string(),
    body: z.unknown().optional(),
    response: confirmationResponse,
  }).optional(),
}).meta({ id: "ProviderApiMapping", description: "Mapeo de la API del proveedor; las plantillas body son JSON configurado por el administrador." });

const providerInputFields = {
  logo: z.string().optional(),
  integration: z.enum(PAYMENT_PROVIDER_INTEGRATIONS).optional(),
  adapter: z.string().optional(),
  baseUrl: z.string().optional(),
  credential: z.string().optional().meta({ writeOnly: true, description: "Credencial de escritura; omitir o dejar vacía conserva la almacenada." }),
  active: z.union([z.boolean(), z.enum(["true", "false"])]).optional(),
  timeoutMs: z.union([z.number(), z.string()]).optional(),
  authHeader: z.string().optional(),
  apiMapping: z.union([ProviderApiMappingSchema, z.string(), z.null()]).optional(),
};
const providerName = z.string().trim().min(1);
const providerMultipartFields = {
  ...providerInputFields,
  logo: z.string().optional().meta({ format: "binary", description: "Imagen de hasta 1500000 bytes." }),
  active: z.enum(["true", "false"]).optional(),
  timeoutMs: z.string().optional(),
  apiMapping: z.string().optional().meta({ description: "Mapeo como texto JSON; vacío o null textual lo elimina." }),
};
export const CreatePaymentProviderInputSchema = z.object({ nombre: providerName, ...providerInputFields })
  .refine((body) => CreatePaymentProviderSchema.safeParse(body).success)
  .meta({ id: "CreatePaymentProviderInput" });
export const UpdatePaymentProviderInputSchema = z.object({ nombre: providerName.optional(), ...providerInputFields, expectedUpdatedAt: expectedUpdatedAtInput })
  .refine((body) => UpdatePaymentProviderSchema.safeParse(body).success)
  .meta({ id: "UpdatePaymentProviderInput" });
export const CreatePaymentProviderMultipartSchema = z.object({ nombre: providerName, ...providerMultipartFields })
  .refine((body) => CreatePaymentProviderSchema.safeParse(body).success)
  .meta({ id: "CreatePaymentProviderMultipart" });
export const UpdatePaymentProviderMultipartSchema = z.object({ nombre: providerName.optional(), ...providerMultipartFields, expectedUpdatedAt: expectedUpdatedAtInput })
  .refine((body) => UpdatePaymentProviderSchema.safeParse(body).success)
  .meta({ id: "UpdatePaymentProviderMultipart" });
