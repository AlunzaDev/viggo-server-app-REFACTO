import { afterEach, describe, expect, it, vi } from "vitest";
import { parseMailerRedirect, redirectedEmail } from "../../src/config/plugins/mailer-redirect";
import { EmailService } from "../../src/infrastructure/email/email.service";

const sendMail = vi.fn(async () => ({}));
const config = vi.hoisted(() => ({ envs: {
  MAILER_HOST: "smtp.example.test", MAILER_EMAIL: "viggo@example.test", MAILER_SECRET_KEY: "secret",
  MAILER_PORT: 465, MAILER_SECURE: true, MAILER_FROM_NAME: "Viggo", MAILER_REDIRECT_TO: "",
} }));
vi.mock("nodemailer", () => ({ default: { createTransport: () => ({ sendMail }) } }));
vi.mock("../../src/config", () => config);

afterEach(() => { sendMail.mockClear(); config.envs.MAILER_REDIRECT_TO = ""; });

describe("MAILER_REDIRECT_TO", () => {
  it("is optional, must be one email and is refused in production", () => {
    expect(parseMailerRedirect("  ", false)).toBe("");
    expect(parseMailerRedirect(" dev@example.test ", false)).toBe("dev@example.test");
    expect(() => parseMailerRedirect("not-an-email", false)).toThrow("single email");
    expect(() => parseMailerRedirect("a@example.test,b@example.test", false)).toThrow("single email");
    expect(() => parseMailerRedirect("dev@example.test", true)).toThrow("not allowed in production");
    expect(parseMailerRedirect("", true)).toBe("");
  });

  it("keeps the original recipient in the subject", () => {
    expect(redirectedEmail("user@example.test", "Recupera tu contraseña", "dev@example.test"))
      .toEqual({ to: "dev@example.test", subject: "[para: user@example.test] Recupera tu contraseña" });
    expect(redirectedEmail(["a@example.test", "b@example.test"], "Aviso", "dev@example.test"))
      .toEqual({ to: "dev@example.test", subject: "[para: a@example.test, b@example.test] Aviso" });
    expect(redirectedEmail("user@example.test", "Aviso", "")).toEqual({ to: "user@example.test", subject: "Aviso" });
  });

  it("the email service sends to the redirect address, or to the recipient when unset", async () => {
    const service = new EmailService();

    config.envs.MAILER_REDIRECT_TO = "dev@example.test";
    expect(await service.sendEmail({ to: "user@example.test", subject: "Valida tu correo", htmlBody: "<p>x</p>" })).toBe(true);
    expect(sendMail).toHaveBeenLastCalledWith(expect.objectContaining({ to: "dev@example.test", subject: "[para: user@example.test] Valida tu correo" }));

    config.envs.MAILER_REDIRECT_TO = "";
    await service.sendEmail({ to: "user@example.test", subject: "Valida tu correo", htmlBody: "<p>x</p>" });
    expect(sendMail).toHaveBeenLastCalledWith(expect.objectContaining({ to: "user@example.test", subject: "Valida tu correo" }));
  });
});
