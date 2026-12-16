import { describe, expect, it, vi } from "vitest";
import { isTransient, MailDeliveryError } from "../../../src/infrastructure/mailer/mail-error";
import type { MailLog, MailLogEntry, MailMessage } from "../../../src/infrastructure/mailer/mail.types";
import { Mailer } from "../../../src/infrastructure/mailer/mailer";
import { MemoryTransport } from "../../../src/infrastructure/mailer/transports";

const message = (overrides: Partial<MailMessage> = {}): MailMessage => ({
  kind: "password_reset",
  to: ["ana@acme.test"],
  cc: ["rh@acme.test"],
  subject: "Tu enlace",
  text: "Hola",
  html: "<p>Hola</p>",
  ...overrides,
});

const smtpError = (props: Record<string, unknown>) => Object.assign(new Error("smtp failure"), props);

function setup(options: { redirectTo?: string; log?: MailLog } = {}) {
  const transport = new MemoryTransport();
  const logger = { info: vi.fn(), error: vi.fn() };
  const mailer = new Mailer({
    transport,
    from: "Viggo <no-reply@viggo.test>",
    logger,
    redirectTo: options.redirectTo,
    log: options.log,
    retryDelaysMs: [0, 0],
  });
  return { transport, mailer, logger };
}

function memoryLog() {
  const entries: MailLogEntry[] = [];
  return { entries, record: async (entry: MailLogEntry) => void entries.push(entry) };
}

describe("Mailer.send", () => {
  it("sends with the sender and returns the receipt", async () => {
    const { transport, mailer } = setup();
    expect(await mailer.send(message())).toEqual({ messageId: "<memory-1@viggo.test>", rejected: [], attempts: 1 });
    expect(transport.sent[0]).toMatchObject({ from: "Viggo <no-reply@viggo.test>", to: ["ana@acme.test"], cc: ["rh@acme.test"] });
  });

  it("with a redirect everything goes to one inbox, without copies, naming the original recipients", async () => {
    const { transport, mailer } = setup({ redirectTo: "yo@dev.test" });
    await mailer.send(message({ html: "<p>Hola <b>Ana</b></p>" }));
    const sent = transport.sent[0]!;
    expect(sent.to).toEqual(["yo@dev.test"]);
    expect(sent.cc).toBeUndefined();
    expect(sent.subject).toBe("[DEV -> ana@acme.test] Tu enlace");
    expect(sent.text).toBe("Correo de desarrollo. Destinatarios originales: ana@acme.test | cc: rh@acme.test\n\nHola");
    expect(sent.html).toContain("Destinatarios originales: ana@acme.test | cc: rh@acme.test</p>");
    expect(sent.html).toContain("<p>Hola <b>Ana</b></p>");
  });

  it("puts the redirect notice inside <body> of a full document and keeps $ literal", async () => {
    const { transport, mailer } = setup({ redirectTo: "yo@dev.test" });
    await mailer.send(message({ html: '<!DOCTYPE html><html><body style="margin:0"><p>$& $1</p></body></html>' }));
    expect(transport.sent[0]!.html).toMatch(
      /^<!DOCTYPE html><html><body style="margin:0"><p style="[^"]+">Correo de desarrollo\. [^<]+<\/p><p>\$& \$1<\/p>/,
    );
  });

  it("escapes the recipients in the redirect notice", async () => {
    const { transport, mailer } = setup({ redirectTo: "yo@dev.test" });
    await mailer.send(message({ to: "<script>@x.test", cc: [] }));
    expect(transport.sent[0]!.html).toContain("&lt;script&gt;@x.test");
  });

  it("retries a 4xx and a dropped connection until it goes out", async () => {
    const { transport, mailer } = setup();
    transport.failNext(smtpError({ responseCode: 451, permanent: false }), smtpError({ code: "ECONNECTION" }));
    expect((await mailer.send(message())).attempts).toBe(3);
    expect(transport.sent).toHaveLength(1);
  });

  it("gives up after 3 attempts with a transient error", async () => {
    const { transport, mailer } = setup();
    transport.failNext(...Array.from({ length: 3 }, () => smtpError({ code: "ETIMEDOUT" })));
    const error = await mailer.send(message()).catch((cause: unknown) => cause);
    expect(error).toBeInstanceOf(MailDeliveryError);
    expect(error).toMatchObject({ attempts: 3, permanent: false, code: "ETIMEDOUT" });
    expect(transport.sent).toHaveLength(0);
  });

  it("does not retry a 5xx nor bad credentials", async () => {
    for (const failure of [
      smtpError({ code: "EENVELOPE", responseCode: 550, permanent: true }),
      smtpError({ code: "EAUTH", responseCode: 454, permanent: false }),
    ]) {
      const { transport, mailer } = setup();
      transport.failNext(failure, smtpError({ code: "ETIMEDOUT" }));
      expect(await mailer.send(message()).catch((cause: unknown) => cause)).toMatchObject({ attempts: 1, permanent: true });
    }
  });
});

describe("Mailer.enqueue", () => {
  it("sends in the background and flush waits for the queue", async () => {
    const { transport, mailer } = setup();
    mailer.enqueue(message({ subject: "uno" }));
    mailer.enqueue(message({ subject: "dos" }));
    expect(await mailer.flush(1_000)).toBe(true);
    expect(transport.sent.map((mail) => mail.subject)).toEqual(["uno", "dos"]);
  });

  it("logs a failure and keeps sending the rest", async () => {
    const { transport, mailer, logger } = setup();
    transport.failNext(smtpError({ code: "EENVELOPE", responseCode: 550, permanent: true }));
    mailer.enqueue(message({ subject: "falla" }));
    mailer.enqueue(message({ subject: "sale" }));
    await mailer.flush(1_000);
    expect(transport.sent.map((mail) => mail.subject)).toEqual(["sale"]);
    expect(logger.error).toHaveBeenCalledWith(
      "[mailer] Background email not sent",
      expect.objectContaining({ subject: "falla", attempts: 1, code: "EENVELOPE" }),
    );
  });

  it("flush returns false and logs the pending subjects when time runs out", async () => {
    const { transport, mailer, logger } = setup();
    vi.spyOn(transport, "send").mockReturnValue(new Promise(() => {}));
    mailer.enqueue(message());
    mailer.enqueue(message({ subject: "pendiente" }));
    expect(await mailer.flush(10)).toBe(false);
    expect(logger.error).toHaveBeenCalledWith("[mailer] Emails not sent at shutdown", { pending: ["pendiente"] });
  });

  it("flush answers at once with nothing pending", async () => {
    expect(await setup().mailer.flush(10)).toBe(true);
  });
});

describe("mail log", () => {
  it("records the delivery with the original recipients and never sends kind to SMTP", async () => {
    const log = memoryLog();
    const { transport, mailer } = setup({ redirectTo: "yo@dev.test", log });
    await mailer.send(message());
    expect(transport.sent[0]).not.toHaveProperty("kind");
    expect(log.entries).toEqual([{
      kind: "password_reset",
      recipients: ["ana@acme.test"],
      cc: ["rh@acme.test"],
      redirectedTo: "yo@dev.test",
      subject: "Tu enlace",
      status: "sent",
      attempts: 1,
      rejected: [],
      messageId: "<memory-1@viggo.test>",
      errorCode: null,
      responseCode: null,
      errorMessage: null,
      durationMs: expect.any(Number),
    }]);
  });

  it("records a permanent failure with its code", async () => {
    const log = memoryLog();
    const { transport, mailer } = setup({ log });
    transport.failNext(smtpError({ code: "EENVELOPE", responseCode: 550, permanent: true }));
    await expect(mailer.send(message({ to: "nadie@acme.test", cc: [] }))).rejects.toThrow();
    expect(log.entries[0]).toMatchObject({
      recipients: ["nadie@acme.test"],
      redirectedTo: null,
      status: "failed",
      attempts: 1,
      errorCode: "EENVELOPE",
      responseCode: 550,
      errorMessage: "smtp failure",
      messageId: null,
    });
  });

  it("records the attempts of a transient failure that never recovered", async () => {
    const log = memoryLog();
    const { transport, mailer } = setup({ log });
    transport.failNext(...Array.from({ length: 3 }, () => smtpError({ code: "ETIMEDOUT" })));
    await expect(mailer.send(message())).rejects.toThrow();
    expect(log.entries[0]).toMatchObject({ status: "failed", attempts: 3, errorCode: "ETIMEDOUT" });
  });

  it("also records what was sent in the background", async () => {
    const log = memoryLog();
    const { mailer } = setup({ log });
    mailer.enqueue(message({ kind: "email_verification" }));
    await mailer.flush(1_000);
    expect(log.entries).toEqual([expect.objectContaining({ kind: "email_verification", status: "sent" })]);
  });

  it("a failing mail log does not turn a sent email into a failed one", async () => {
    const { mailer, logger } = setup({ log: { record: () => Promise.reject(new Error("db down")) } });
    await expect(mailer.send(message())).resolves.toMatchObject({ attempts: 1 });
    expect(logger.error).toHaveBeenCalledWith("[mailer] Could not save the mail log", expect.objectContaining({ subject: "Tu enlace" }));
  });

  it("a failing mail log on a failed email still throws the email error", async () => {
    const { transport, mailer } = setup({ log: { record: () => Promise.reject(new Error("db down")) } });
    transport.failNext(smtpError({ code: "EAUTH", responseCode: 535, permanent: true }));
    await expect(mailer.send(message())).rejects.toMatchObject({ code: "EAUTH" });
  });
});

describe("isTransient", () => {
  it.each([
    [{ permanent: false, responseCode: 421 }, true],
    [{ permanent: true, responseCode: 550 }, false],
    [{ responseCode: 503 }, true],
    [{ responseCode: 552 }, false],
    [{ code: "ESOCKET" }, true],
    [{ code: "EAUTH" }, false],
    [{ code: "EMESSAGE" }, false],
    [null, false],
  ])("%j is transient: %s", (error, expected) => {
    expect(isTransient(error)).toBe(expected);
  });
});
