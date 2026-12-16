import { readFileSync } from "node:fs";
import path from "node:path";
import type { AccountMailer } from "../../domain/ports/email/account-mailer";
import type { Mailer } from "./mailer";
import type { MailAttachment, MailKind } from "./mail.types";
import { emailVerificationMail, passwordResetMail } from "./templates/account";
import { LOGO_CID, type RenderedMail } from "./templates/layout";

const LOGO_PATH = path.resolve(process.cwd(), "public", "email", "viggo-icon-white.png");

let logo: MailAttachment | null = null;
const logoAttachment = (): MailAttachment => {
  logo ??= {
    filename: "viggo-icon.png",
    content: readFileSync(LOGO_PATH),
    contentType: "image/png",
    cid: LOGO_CID,
    contentDisposition: "inline",
  };
  return logo;
};

export class MailerAccountMailer implements AccountMailer {
  constructor(private readonly mailer: Mailer) {}

  async sendPasswordReset(input: { to: string; name?: string | null; url: string; ttlMs: number }) {
    await this.send("password_reset", input.to, passwordResetMail(input));
  }

  async sendEmailValidation(input: { to: string; url: string; ttlMs: number }) {
    await this.send("email_verification", input.to, emailVerificationMail(input));
  }

  private async send(kind: MailKind, to: string, mail: RenderedMail) {
    await this.mailer.send({ kind, to, ...mail, attachments: [logoAttachment()] });
  }
}
