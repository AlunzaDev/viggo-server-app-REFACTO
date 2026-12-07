-- Preserve the actual charge time required by external parking payment APIs.
ALTER TABLE "external_payment_orders"
ADD COLUMN "paid_at" TIMESTAMPTZ(3);
