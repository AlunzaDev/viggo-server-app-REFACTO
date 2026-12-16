import { parseMailerRedirect } from "./mailer-redirect";

export type MailDriver = "smtp" | "console";

export type MailConfig = {
  driver: MailDriver;
  from: string;
  smtpHost: string;
  smtpPort: number;
  smtpSecure: boolean;
  smtpUser: string;
  smtpPass: string;
  /** Emails per second at most, across all SMTP connections. */
  rateLimit: number;
  redirectTo: string;
};

const text = (raw: Record<string, string | undefined>, key: string) => (raw[key] ?? "").trim();

const integer = (value: string, fallback: number, min: number, max: number, key: string) => {
  if (!value) return fallback;
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < min || parsed > max) {
    throw new Error(`${key} must be an integer between ${min} and ${max}.`);
  }
  return parsed;
};

/**
 * MAIL_* and SMTP_* (docs/correo.md). Refuses a setup that would lose emails or send them
 * to real people by mistake: SMTP without host, the console driver in production, or
 * MAILER_REDIRECT_TO in production.
 */
export const parseMailConfig = (raw: Record<string, string | undefined>, isProd: boolean): MailConfig => {
  const driver = text(raw, "MAIL_DRIVER").toLowerCase() || "console";
  if (driver !== "smtp" && driver !== "console") {
    throw new Error(`MAIL_DRIVER must be "smtp" or "console", not "${driver}".`);
  }
  const smtpHost = text(raw, "SMTP_HOST");
  if (driver === "smtp" && !smtpHost) throw new Error("MAIL_DRIVER=smtp requires SMTP_HOST.");
  if (isProd && driver !== "smtp") throw new Error("MAIL_DRIVER must be smtp in production.");

  const smtpUser = text(raw, "SMTP_USER");
  const secure = text(raw, "SMTP_SECURE").toLowerCase();
  return {
    driver,
    from: text(raw, "MAIL_FROM") || `Viggo <${smtpUser || "no-reply@viggo.local"}>`,
    smtpHost,
    smtpPort: integer(text(raw, "SMTP_PORT"), 465, 1, 65535, "SMTP_PORT"),
    smtpSecure: secure ? secure === "true" : true,
    smtpUser,
    smtpPass: text(raw, "SMTP_PASS"),
    rateLimit: integer(text(raw, "MAIL_RATE_LIMIT"), 5, 1, 100, "MAIL_RATE_LIMIT"),
    redirectTo: parseMailerRedirect(raw.MAILER_REDIRECT_TO ?? "", isProd),
  };
};
