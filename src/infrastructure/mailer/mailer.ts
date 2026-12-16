import { isTransient, type MailDeliveryError, toDeliveryError } from "./mail-error";
import type {
  MailerLogger,
  MailLog,
  MailLogEntry,
  MailMessage,
  MailReceipt,
  MailTransport,
} from "./mail.types";
import { redirectMessage } from "./redirect";

export type MailerOptions = {
  transport: MailTransport;
  from: string;
  logger: MailerLogger;
  redirectTo?: string;
  log?: MailLog;
  /** Wait before each retry; its length + 1 is the most attempts. */
  retryDelaysMs?: number[];
};

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

const asList = (value: string | string[] | undefined) =>
  Array.isArray(value) ? value : value ? [value] : [];

/**
 * The only way out for email (docs/correo.md): redirection in development, retries of
 * transient failures, a background queue and one mail log row per delivery. It reads neither
 * env nor the database, so it can be tested alone.
 */
export class Mailer {
  private readonly retryDelaysMs: number[];
  private readonly pending: MailMessage[] = [];
  private processing: Promise<void> | null = null;

  constructor(private readonly options: MailerOptions) {
    this.retryDelaysMs = options.retryDelaysMs ?? [1_000, 4_000];
  }

  /** Sends and waits: returns the receipt or throws MailDeliveryError. Always logged. */
  async send(message: MailMessage): Promise<MailReceipt> {
    const startedAt = Date.now();
    try {
      const receipt = await this.deliver(message);
      await this.record(message, startedAt, { status: "sent", ...receipt });
      return receipt;
    } catch (error) {
      const failure = toDeliveryError(error, 1);
      await this.record(message, startedAt, {
        status: "failed",
        attempts: failure.attempts,
        errorCode: failure.code,
        responseCode: failure.responseCode,
        errorMessage: failure.message.slice(0, 500),
      });
      throw failure;
    }
  }

  /** In the background: the caller does not wait; failures go to the log. */
  enqueue(message: MailMessage): void {
    this.pending.push(message);
    this.processing ??= this.drain();
  }

  /** Waits for the queue to empty (on shutdown). False when the time ran out. */
  async flush(timeoutMs = 10_000): Promise<boolean> {
    if (!this.processing) return true;
    let timer: NodeJS.Timeout | undefined;
    const timedOut = new Promise<false>((resolve) => {
      timer = setTimeout(() => resolve(false), timeoutMs);
    });
    const done = await Promise.race([this.processing.then(() => true as const), timedOut]);
    clearTimeout(timer);
    if (!done) {
      this.options.logger.error("[mailer] Emails not sent at shutdown", {
        pending: this.pending.map((message) => message.subject),
      });
    }
    return done;
  }

  async verify(): Promise<void> {
    await this.options.transport.verify?.();
  }

  close(): void {
    this.options.transport.close?.();
  }

  private async deliver(message: MailMessage): Promise<MailReceipt> {
    const { redirectTo, from, transport } = this.options;
    const { kind: _kind, ...content } = redirectTo ? redirectMessage(message, redirectTo) : message;
    void _kind;
    const mail = { ...content, from };
    const maxAttempts = this.retryDelaysMs.length + 1;
    for (let attempt = 1; ; attempt++) {
      try {
        const result = await transport.send(mail);
        return { ...result, attempts: attempt };
      } catch (error) {
        if (attempt >= maxAttempts || !isTransient(error)) throw toDeliveryError(error, attempt);
        await wait(this.retryDelaysMs[attempt - 1]!);
      }
    }
  }

  /** A mail log failure never turns a delivered email into a failed one: it is only logged. */
  private async record(
    message: MailMessage,
    startedAt: number,
    result: Partial<MailLogEntry> & Pick<MailLogEntry, "status" | "attempts">,
  ): Promise<void> {
    if (!this.options.log) return;
    try {
      await this.options.log.record({
        kind: message.kind,
        recipients: asList(message.to),
        cc: message.cc ?? [],
        redirectedTo: this.options.redirectTo || null,
        subject: message.subject.slice(0, 255),
        rejected: [],
        messageId: null,
        errorCode: null,
        responseCode: null,
        errorMessage: null,
        durationMs: Date.now() - startedAt,
        ...result,
      });
    } catch (error) {
      this.options.logger.error("[mailer] Could not save the mail log", { subject: message.subject, error });
    }
  }

  private async drain(): Promise<void> {
    for (let message = this.pending.shift(); message; message = this.pending.shift()) {
      try {
        await this.send(message);
      } catch (error) {
        const failure = error as MailDeliveryError;
        this.options.logger.error("[mailer] Background email not sent", {
          subject: message.subject,
          recipients: [...asList(message.to), ...(message.cc ?? [])],
          attempts: failure.attempts,
          code: failure.code,
          error: failure.message,
        });
      }
    }
    this.processing = null;
  }
}
