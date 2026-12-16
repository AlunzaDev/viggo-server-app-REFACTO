import nodemailer from "nodemailer";
import type { MailerLogger, MailTransport, OutgoingMail } from "./mail.types";

export type SmtpConfig = {
  host: string;
  port: number;
  secure: boolean;
  user: string;
  pass: string;
  /** Emails per second across all connections. */
  rateLimit: number;
};

const addressText = (value: unknown): string =>
  typeof value === "string" ? value : String((value as { address?: string })?.address ?? value);

/** SMTP with reused connections, a steady pace (provider limits) and time limits. */
export function createSmtpTransport(config: SmtpConfig): MailTransport {
  const transporter = nodemailer.createTransport({
    pool: true,
    maxConnections: 3,
    rateDelta: 1000,
    rateLimit: config.rateLimit,
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 30_000,
    host: config.host,
    port: config.port,
    secure: config.secure,
    auth: config.user || config.pass ? { user: config.user, pass: config.pass } : undefined,
  });
  return {
    async send(mail) {
      const info = await transporter.sendMail(mail);
      return {
        messageId: info.messageId ?? null,
        rejected: (info.rejected ?? []).map(addressText),
      };
    },
    async verify() {
      await transporter.verify();
    },
    close() {
      transporter.close();
    },
  };
}

/** Development without SMTP: writes the email to the log, without the HTML or attachment bytes. */
export function createConsoleTransport(logger: MailerLogger): MailTransport {
  return {
    async send(mail) {
      logger.info("[mailer:console]", {
        to: mail.to,
        cc: mail.cc,
        subject: mail.subject,
        text: mail.text,
        attachments: mail.attachments?.map(
          (item) => `${item.filename} (${item.contentType}, ${item.content.length} bytes)`,
        ),
      });
      return { messageId: null, rejected: [] };
    },
  };
}

/** Tests: keeps the emails instead of sending them and can simulate failures. */
export class MemoryTransport implements MailTransport {
  readonly sent: OutgoingMail[] = [];
  private readonly failures: unknown[] = [];

  failNext(...errors: unknown[]): void {
    this.failures.push(...errors);
  }

  async send(mail: OutgoingMail) {
    const failure = this.failures.shift();
    if (failure !== undefined) throw failure;
    this.sent.push(mail);
    return { messageId: `<memory-${this.sent.length}@viggo.test>`, rejected: [] };
  }
}
