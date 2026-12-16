import { describe, expect, it } from "vitest";
import { parseMailConfig } from "../../src/config/plugins/mail-config";

describe("parseMailConfig", () => {
  it("defaults to the console driver outside production", () => {
    expect(parseMailConfig({}, false)).toEqual({
      driver: "console",
      from: "Viggo <no-reply@viggo.local>",
      smtpHost: "",
      smtpPort: 465,
      smtpSecure: true,
      smtpUser: "",
      smtpPass: "",
      rateLimit: 5,
      redirectTo: "",
    });
  });

  it("reads the SMTP settings and takes the sender from the account", () => {
    expect(parseMailConfig({
      MAIL_DRIVER: "SMTP", SMTP_HOST: "smtp.example.test", SMTP_PORT: "587", SMTP_SECURE: "false",
      SMTP_USER: "viggo@example.test", SMTP_PASS: "secret", MAIL_RATE_LIMIT: "2",
    }, true)).toMatchObject({
      driver: "smtp", from: "Viggo <viggo@example.test>", smtpPort: 587, smtpSecure: false, rateLimit: 2,
    });
  });

  it("refuses a setup that would lose emails", () => {
    expect(() => parseMailConfig({ MAIL_DRIVER: "ses" }, false)).toThrow('MAIL_DRIVER must be "smtp" or "console"');
    expect(() => parseMailConfig({ MAIL_DRIVER: "smtp" }, false)).toThrow("MAIL_DRIVER=smtp requires SMTP_HOST.");
    expect(() => parseMailConfig({}, true)).toThrow("MAIL_DRIVER must be smtp in production.");
    expect(() => parseMailConfig({ MAIL_RATE_LIMIT: "0" }, false)).toThrow("MAIL_RATE_LIMIT must be an integer between 1 and 100.");
  });

  it("accepts MAILER_REDIRECT_TO only outside production and only one address", () => {
    expect(parseMailConfig({ MAILER_REDIRECT_TO: " dev@example.test " }, false).redirectTo).toBe("dev@example.test");
    expect(() => parseMailConfig({ MAILER_REDIRECT_TO: "a@x.test,b@x.test" }, false)).toThrow("single email address");
    expect(() => parseMailConfig({ MAIL_DRIVER: "smtp", SMTP_HOST: "h", MAILER_REDIRECT_TO: "dev@example.test" }, true))
      .toThrow("MAILER_REDIRECT_TO is not allowed in production");
  });
});
