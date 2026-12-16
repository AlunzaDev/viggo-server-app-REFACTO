import { describe, expect, it, vi } from "vitest";
import { AuthService, EMAIL_VALIDATION_WINDOW_MS, PASSWORD_RESET_WINDOW_MS } from "../../src/application/services/auth/auth.service";
import type { ForgotPasswordDto } from "../../src/domain/dtos";
import type { AccountMailer } from "../../src/domain/ports/email/account-mailer";
import type { AuthRepository } from "../../src/domain/repositories/auth/auth.repository";
import type { PermissionProfileRepository } from "../../src/domain/repositories/auth/permission-profile.repository";
import type { PasswordHasher } from "../../src/domain/ports/auth/password-hasher";
import type { TokenSigner } from "../../src/domain/ports/auth/token-signer";

const setup = (failing = false) => {
  const repository = {
    findByCorreo: vi.fn(async () => ({ id: "u1", correo: "ana@example.test", nombre: "Ana", estado: true })),
    savePasswordResetToken: vi.fn(async () => undefined),
    saveEmailValidationToken: vi.fn(async () => undefined),
  };
  const send = vi.fn(async () => {
    if (failing) throw new Error("smtp down");
  });
  const mailer: AccountMailer = { sendPasswordReset: send, sendEmailValidation: send };
  const service = new AuthService(
    repository as unknown as AuthRepository,
    mailer,
    "https://admin.viggo.test/",
    {} as PermissionProfileRepository,
    {} as PasswordHasher,
    {} as TokenSigner,
  );
  return { service, send };
};

const forgot = { correo: "ana@example.test" } as ForgotPasswordDto;

describe("AuthService account emails", () => {
  it("sends the password reset link with its expiry", async () => {
    const { service, send } = setup();
    await service.forgotPassword(forgot);
    expect(send).toHaveBeenCalledWith({
      to: "ana@example.test",
      name: "Ana",
      url: expect.stringMatching(/^https:\/\/admin\.viggo\.test\/reset-password\/[0-9a-f]{64}$/),
      ttlMs: PASSWORD_RESET_WINDOW_MS,
    });
  });

  it("sends the email validation link with its expiry", async () => {
    const { service, send } = setup();
    await service.sendEmailValidationLink("u1", "ana@example.test");
    expect(send).toHaveBeenCalledWith({
      to: "ana@example.test",
      url: expect.stringMatching(/^https:\/\/admin\.viggo\.test\/api\/auth\/validate-email\/[0-9a-f]{64}$/),
      ttlMs: EMAIL_VALIDATION_WINDOW_MS,
    });
  });

  it("answers 500 without the delivery details when the email fails", async () => {
    const { service } = setup(true);
    const expected = { statusCode: 500, message: "No se pudo enviar el correo" };
    await expect(service.forgotPassword(forgot)).rejects.toMatchObject(expected);
    await expect(service.sendEmailValidationLink("u1", "ana@example.test")).rejects.toMatchObject(expected);
  });
});
