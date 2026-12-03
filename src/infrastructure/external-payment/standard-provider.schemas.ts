import { z } from "zod";

const textSchema = z.string().min(1).max(256).refine((value) => Boolean(value.trim()));
const isoDateSchema = textSchema.refine((value) => Number.isFinite(Date.parse(value)));

export const standardQuoteSchema = z.object({
  reference: textSchema,
  ticket: textSchema,
  parking: z.object({ id: textSchema, name: textSchema }),
  amountMinor: z.number().safe().int(),
  currency: textSchema,
  expiresAt: isoDateSchema,
  status: z.enum(["payable", "paid", "expired"]),
});

export const standardConfirmationSchema = z.object({
  confirmationReference: textSchema,
});

export const standardConfirmationStatusSchema = standardConfirmationSchema;

export const mappedTextSchema = z.preprocess(
  (value) => typeof value === "number" && Number.isFinite(value) ? String(value) : value,
  textSchema.transform((value) => value.trim()),
);

export const mappedNumberSchema = z.preprocess(
  (value) => typeof value === "string" && value.trim() ? Number(value.trim()) : value,
  z.number().finite(),
);
