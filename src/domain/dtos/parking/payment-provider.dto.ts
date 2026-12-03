import { PROVIDER_TIMEOUT_RANGE_MS, type PaymentProviderInput, type PaymentProviderIntegration } from "../../entities/parking/payment-provider.entity";
import { z, requiredText } from "../shared/zod";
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
}, { error: "Datos inválidos" }).transform((body) => Object.fromEntries(
  Object.entries(body).filter(([, value]) => value !== undefined),
) as Partial<PaymentProviderInput>);

export type CreatePaymentProviderDto = z.infer<typeof CreatePaymentProviderSchema>;
export type UpdatePaymentProviderDto = z.infer<typeof UpdatePaymentProviderSchema>;
