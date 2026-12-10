import nodemailer from "nodemailer";
import { existsSync } from "node:fs";
import path from "node:path";
import { envs } from "../../config";
import { redirectedEmail } from "../../config/plugins/mailer-redirect";
import type { EmailSender, SendEmailOptions } from "../../domain/ports/email/email-sender";
import { logger } from "../../config/plugins/logger.plugin";

export class EmailService implements EmailSender {
  private readonly logoPath = path.resolve(
    process.cwd(),
    "public",
    "email",
    "viggo-icon-white.png",
  );

  private readonly isMailerConfigured = Boolean(
    envs.MAILER_HOST && envs.MAILER_EMAIL && envs.MAILER_SECRET_KEY,
  );

  private readonly transporter = this.isMailerConfigured
    ? nodemailer.createTransport({
        host: envs.MAILER_HOST,
        port: envs.MAILER_PORT,
        secure: envs.MAILER_SECURE,
        auth: {
          user: envs.MAILER_EMAIL,
          pass: envs.MAILER_SECRET_KEY,
        },
      })
    : null;

  async sendEmail(options: SendEmailOptions): Promise<boolean> {
    const { htmlBody } = options;
    const { to, subject } = redirectedEmail(options.to, options.subject, envs.MAILER_REDIRECT_TO);

    if (!this.transporter) {
      logger.warn(
        "Email not sent: SMTP configuration is incomplete. Set MAILER_HOST, MAILER_EMAIL and MAILER_SECRET_KEY to enable email delivery.",
      );
      return false;
    }

    try {
      await this.transporter.sendMail({
        from: envs.MAILER_FROM_NAME
          ? `"${envs.MAILER_FROM_NAME}" <${envs.MAILER_EMAIL}>`
          : envs.MAILER_EMAIL,
        to,
        subject,
        html: htmlBody,
        attachments: existsSync(this.logoPath)
          ? [
              {
                filename: "viggo-icon.png",
                path: this.logoPath,
                cid: "viggo-logo",
              },
            ]
          : [],
      });

      return true;
    } catch (error) {
      logger.error("Error sending email:", error);
      return false;
    }
  }
}
