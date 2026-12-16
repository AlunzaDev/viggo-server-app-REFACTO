import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { PostgresDatabase } from "../../src/data/postgres";
import { Mailer } from "../../src/infrastructure/mailer/mailer";
import { PostgresMailLog } from "../../src/infrastructure/mailer/postgres-mail-log";
import { MemoryTransport } from "../../src/infrastructure/mailer/transports";

// REFACTO#122: one mail_logs row per delivery, sent or failed.
const db = () => PostgresDatabase.client;
const tag = `mail-${randomUUID().slice(0, 8)}`;
const smtpError = (props: Record<string, unknown>) => Object.assign(new Error("smtp failure"), props);

const setup = () => {
  const transport = new MemoryTransport();
  const mailer = new Mailer({
    transport,
    from: "Viggo <no-reply@viggo.test>",
    logger: { info: vi.fn(), error: vi.fn() },
    redirectTo: "dev@viggo.test",
    log: new PostgresMailLog(),
    retryDelaysMs: [0, 0],
  });
  return { transport, mailer };
};

const send = (mailer: Mailer, subject: string) =>
  mailer.send({ kind: "password_reset", to: `${tag}@example.test`, subject: `${tag} ${subject}`, text: "x", html: "<p>x</p>" });

const row = (subject: string) => db().mailLog.findFirstOrThrow({ where: { subject: `${tag} ${subject}` } });

describe("PostgresMailLog", () => {
  beforeAll(async () => {
    await PostgresDatabase.connect({ databaseUrl: process.env.DATABASE_URL!, poolMax: 2 });
  });

  afterAll(async () => {
    await db().mailLog.deleteMany({ where: { subject: { startsWith: tag } } });
    await PostgresDatabase.disconnect();
  });

  it("saves a sent email with the original recipient and the redirect", async () => {
    const { mailer } = setup();
    await send(mailer, "sent");
    expect(await row("sent")).toMatchObject({
      kind: "password_reset",
      recipients: [`${tag}@example.test`],
      cc: [],
      redirectedTo: "dev@viggo.test",
      status: "sent",
      attempts: 1,
      messageId: "<memory-1@viggo.test>",
      errorCode: null,
    });
  });

  it("saves a permanent failure with its codes", async () => {
    const { transport, mailer } = setup();
    transport.failNext(smtpError({ code: "EENVELOPE", responseCode: 550, permanent: true }));
    await expect(send(mailer, "permanent")).rejects.toThrow();
    expect(await row("permanent")).toMatchObject({
      status: "failed", attempts: 1, errorCode: "EENVELOPE", responseCode: 550, errorMessage: "smtp failure", messageId: null,
    });
  });

  it("saves the attempts of a transient failure that never recovered", async () => {
    const { transport, mailer } = setup();
    transport.failNext(...Array.from({ length: 3 }, () => smtpError({ code: "ETIMEDOUT" })));
    await expect(send(mailer, "transient")).rejects.toThrow();
    expect(await row("transient")).toMatchObject({ status: "failed", attempts: 3, errorCode: "ETIMEDOUT", responseCode: null });
  });
});
