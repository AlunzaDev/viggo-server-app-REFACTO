import { envs } from "../../config";
import { logger } from "../../config/plugins/logger.plugin";
import { Mailer } from "./mailer";
import { PostgresMailLog } from "./postgres-mail-log";
import { createConsoleTransport, createSmtpTransport } from "./transports";

const createMailer = (): Mailer =>
  new Mailer({
    transport:
      envs.MAIL_DRIVER === "smtp"
        ? createSmtpTransport({
            host: envs.SMTP_HOST,
            port: envs.SMTP_PORT,
            secure: envs.SMTP_SECURE,
            user: envs.SMTP_USER,
            pass: envs.SMTP_PASS,
            rateLimit: envs.MAIL_RATE_LIMIT,
          })
        : createConsoleTransport(logger),
    from: envs.MAIL_FROM,
    redirectTo: envs.MAILER_REDIRECT_TO || undefined,
    log: new PostgresMailLog(),
    logger,
  });

/** The API's only mailer (one SMTP pool for the whole process). */
export const mailer = createMailer();
