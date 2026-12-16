-- Every email the API tries to send, for support and to see delivery failures.
CREATE TABLE "mail_logs" (
    "id" UUID NOT NULL,
    "kind" VARCHAR(30) NOT NULL,
    "recipients" TEXT[],
    "cc" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "redirected_to" VARCHAR(254),
    "subject" VARCHAR(255) NOT NULL,
    "status" VARCHAR(10) NOT NULL,
    "attempts" INTEGER NOT NULL,
    "rejected" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "message_id" VARCHAR(255),
    "error_code" VARCHAR(30),
    "response_code" INTEGER,
    "error_message" VARCHAR(500),
    "duration_ms" INTEGER NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "mail_logs_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "idx_mail_logs_created" ON "mail_logs"("created_at");

CREATE INDEX "idx_mail_logs_status_created" ON "mail_logs"("status", "created_at");
