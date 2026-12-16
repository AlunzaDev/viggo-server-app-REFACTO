import express from "express";
import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { emailVerificationMail, passwordResetMail } from "../../../src/infrastructure/mailer/templates/account";
import { renderMail } from "../../../src/infrastructure/mailer/templates/layout";
import { MAIL_PREVIEWS, mailPreviewRoutes } from "../../../src/presentation/routes/dev/mail-preview.routes";

const RESET_URL = "https://viggo.example/reset-password/abc";

describe("account emails", () => {
  it("password reset: greeting, button, expiry, fallback link and what to do if not asked", () => {
    const mail = passwordResetMail({ url: RESET_URL, ttlMs: 30 * 60_000, name: "Ana" });
    expect(mail.subject).toBe("Recupera tu contraseña de Viggo");
    expect(mail.text).toBe([
      "Hola, Ana.",
      "Recibimos una solicitud para cambiar la contraseña de tu cuenta de Viggo.",
      `Cambiar mi contraseña: ${RESET_URL}`,
      "El enlace es de un solo uso y vence en 30 minutos.",
      "Si no lo pediste, ignora este correo: tu contraseña no cambia.",
      "Enviado desde Viggo. No respondas a este correo.",
    ].join("\n\n"));
    expect(mail.html).toContain(`href="${RESET_URL}" target="_blank"`);
    expect(mail.html).toContain("Si el botón no funciona");
    expect(mail.html).toContain('src="cid:viggo-logo"');
  });

  it("password reset without a name skips the greeting", () => {
    expect(passwordResetMail({ url: RESET_URL, ttlMs: 30 * 60_000, name: "  " }).text.startsWith("Recibimos")).toBe(true);
  });

  it("email validation says the expiry in hours or days", () => {
    expect(emailVerificationMail({ url: RESET_URL, ttlMs: 2 * 3_600_000 }).text).toContain("El enlace vence en 2 horas.");
    expect(emailVerificationMail({ url: RESET_URL, ttlMs: 30 * 86_400_000 }).text).toContain("El enlace vence en 30 días.");
  });

  it("escapes every value and only accepts http(s) links", () => {
    const mail = passwordResetMail({ url: "javascript:alert(1)", ttlMs: 60_000, name: '<script>alert(1)</script> "A&B"' });
    expect(mail.html).not.toContain("<script>");
    expect(mail.html).toContain("&lt;script&gt;alert(1)&lt;/script&gt; &quot;A&amp;B&quot;");
    expect(mail.html).not.toContain("javascript:");
    expect(mail.html).toContain('href="#"');
  });
});

describe("base template", () => {
  it("is a full light-mode document with a hidden preheader", () => {
    const { html } = renderMail({ subject: "Asunto <x>", preheader: "Se ve en la bandeja", blocks: [{ type: "paragraph", text: "Hola" }] });
    expect(html.startsWith("<!DOCTYPE html>")).toBe(true);
    expect(html).toContain('<meta name="color-scheme" content="light">');
    expect(html).toContain("<title>Asunto &lt;x&gt;</title>");
    expect(html).toContain('mso-hide:all">Se ve en la bandeja</div>');
  });
});

describe("email snapshots", () => {
  it.each(Object.keys(MAIL_PREVIEWS))("%s", (kind) => {
    const mail = MAIL_PREVIEWS[kind]!();
    expect(mail.subject).toMatchSnapshot("subject");
    expect(mail.text).toMatchSnapshot("text");
    expect(mail.html).toMatchSnapshot("html");
  });
});

describe("mail preview", () => {
  let server: Server;
  let base = "";
  beforeAll(async () => {
    const app = express();
    app.use("/api/dev/mail-preview", mailPreviewRoutes());
    server = await new Promise<Server>((resolve) => {
      const listening = app.listen(0, "127.0.0.1", () => resolve(listening));
    });
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/dev/mail-preview`;
  });
  afterAll(() => new Promise<void>((resolve) => server.close(() => resolve())));

  it("lists the emails and shows each one as HTML or text", async () => {
    expect(await (await fetch(base)).text()).toContain('href="/api/dev/mail-preview/password_reset"');
    const html = await fetch(`${base}/email_verification`);
    expect(html.headers.get("content-type")).toContain("text/html");
    expect(await html.text()).toContain("Validar mi correo");
    const text = await (await fetch(`${base}/password_reset?format=text`)).text();
    expect(text.startsWith("Asunto: Recupera tu contraseña de Viggo")).toBe(true);
    expect((await fetch(`${base}/nada`)).status).toBe(404);
  });
});
