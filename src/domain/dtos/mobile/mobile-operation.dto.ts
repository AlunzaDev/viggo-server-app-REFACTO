import { z } from "../shared/zod";

const text = z.unknown().optional().transform((value) => String(value ?? "").trim());
const fields = { moduleToken: text, projectId: text };

export const CreateMobileTicketSchema = z.object({
  moduleToken: text.pipe(z.string().min(1, "moduleToken es requerido")),
  projectId: text.pipe(z.string().min(1, "projectId es requerido")),
});
export const PensionPassAccessSchema = z.object(fields).refine(
  (body) => Boolean(body.moduleToken && body.projectId), "projectId y moduleToken son requeridos",
);
export const ExitMobileTicketSchema = z.object(fields).refine(
  (body) => Boolean(body.moduleToken && body.projectId), "Idempotency-Key, projectId y moduleToken son requeridos",
);
export const PensionPassAccessParamsSchema = z.object({ id: text });
export const TicketPaymentIntentSchema = z.object({ ticketId: text });
const finite = (value: unknown) => Number.isFinite(Number(value)) ? Number(value) : undefined;
export const MobileHistoryQuerySchema = z.object({
  page: z.unknown().optional().transform((value) => Math.max(1, Number(value) || 1)),
  limit: z.unknown().optional().transform((value) => Math.min(100, Math.max(1, Number(value) || 10))),
  from: z.unknown().optional().transform(finite),
  to: z.unknown().optional().transform(finite),
}).transform((value): { page: number; limit: number; from?: number; to?: number } => value);
export type CreateMobileTicketDto = z.infer<typeof CreateMobileTicketSchema> & { idempotencyKey: string };
export type ExitMobileTicketDto = z.infer<typeof ExitMobileTicketSchema> & { idempotencyKey: string };
export type PensionPassAccessDto = z.infer<typeof PensionPassAccessSchema> & { idempotencyKey: string; pensionPassId: string };
export type TicketPaymentIntentDto = z.infer<typeof TicketPaymentIntentSchema> & { idempotencyKey: string };
export type MobileHistoryQueryDto = z.infer<typeof MobileHistoryQuerySchema>;

const mobileInputFields = { moduleToken: z.string().trim().min(1), projectId: z.string().trim().min(1) };
export const CreateMobileTicketInputSchema = z.object(mobileInputFields)
  .refine((body) => CreateMobileTicketSchema.safeParse(body).success).meta({ id: "CreateMobileTicketInput" });
export const ExitMobileTicketInputSchema = z.object(mobileInputFields)
  .refine((body) => ExitMobileTicketSchema.safeParse(body).success).meta({ id: "ExitMobileTicketInput" });
export const PensionPassAccessInputSchema = z.object(mobileInputFields)
  .refine((body) => PensionPassAccessSchema.safeParse(body).success).meta({ id: "PensionPassAccessInput" });
export const MobileHistoryInputSchema = z.object({
  page: z.number().optional(), limit: z.number().optional(), from: z.number().optional(), to: z.number().optional(),
}).refine((query) => MobileHistoryQuerySchema.safeParse(query).success).meta({ id: "MobileHistoryInput" });
export const PensionPassAccessParamsInputSchema = z.object({ id: z.string() })
  .refine((params) => PensionPassAccessParamsSchema.safeParse(params).success).meta({ id: "PensionPassAccessParamsInput" });
export const TicketPaymentIntentParamsInputSchema = z.object({ ticketId: z.string() })
  .refine((params) => TicketPaymentIntentSchema.safeParse(params).success).meta({ id: "TicketPaymentIntentParamsInput" });
