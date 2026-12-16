import { Router } from "express";
import { EMAIL_VALIDATION_WINDOW_MS, PASSWORD_RESET_WINDOW_MS } from "../../../application/services/auth/auth.service";
import { emailVerificationMail, passwordResetMail } from "../../../infrastructure/mailer/templates/account";
import type { RenderedMail } from "../../../infrastructure/mailer/templates/layout";

/** Every email with sample data. The logo is an attachment, so the preview shows it broken. */
export const MAIL_PREVIEWS: Record<string, () => RenderedMail> = {
  password_reset: () =>
    passwordResetMail({ url: "https://viggo.example/reset-password/ejemplo", ttlMs: PASSWORD_RESET_WINDOW_MS, name: "Ana" }),
  email_verification: () =>
    emailVerificationMail({ url: "https://viggo.example/api/auth/validate-email/ejemplo", ttlMs: EMAIL_VALIDATION_WINDOW_MS }),
};

/** Development only (mounted when PROD=false): GET / lists the emails, GET /:kind shows one (?format=text for the text). */
export const mailPreviewRoutes = (): Router => {
  const router = Router();
  router.get("/", (req, res) => {
    const links = Object.keys(MAIL_PREVIEWS)
      .map((kind) => `<li><a href="${req.baseUrl}/${kind}">${kind}</a> · <a href="${req.baseUrl}/${kind}?format=text">texto</a></li>`)
      .join("");
    res.type("html").send(`<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><title>Correos de Viggo</title></head><body><h1>Correos de Viggo</h1><ul>${links}</ul></body></html>`);
  });
  router.get("/:kind", (req, res) => {
    const preview = MAIL_PREVIEWS[req.params.kind];
    if (!preview) {
      res.status(404).json({ error: "Correo no encontrado" });
      return;
    }
    const mail = preview();
    if (req.query.format === "text") {
      res.type("text/plain; charset=utf-8").send(`Asunto: ${mail.subject}\n\n${mail.text}`);
      return;
    }
    res.type("html").send(mail.html);
  });
  return router;
};
