import crypto from "crypto";

import {
  resetPasswordExpiredHtml,
  resetPasswordPageHtml,
} from "../../../config";

import {
  USER_APPS,
  type UserAppAccess,
} from "../../../domain/constants";
import {
  ForgotPasswordDto,
  RegisterUserDto,
  ResendValidationEmailDto,
  ResetPasswordDto,
} from "../../../domain/dtos";
import {
  UserEntity,
  type UserAppPermission,
} from "../../../domain/entities/auth/user.entity";
import type { PermissionProfileEntity } from "../../../domain/entities/auth/permission-profile.entity";
import { CustomError } from "../../../domain/errors/custom.error";
import type { PasswordHasher } from "../../../domain/ports/auth/password-hasher";
import type { TokenSigner } from "../../../domain/ports/auth/token-signer";
import type { AccountMailer } from "../../../domain/ports/email/account-mailer";
import { AuthRepository } from "../../../domain/repositories/auth/auth.repository";
import { PermissionProfileRepository } from "../../../domain/repositories/auth/permission-profile.repository";
import { validateApplicationAccess, validateUserStatus } from "../../../domain/policies/auth/auth-access-policy";

export const PASSWORD_RESET_WINDOW_MS = 30 * 60 * 1000;
export const EMAIL_VALIDATION_WINDOW_MS = 30 * 24 * 60 * 60 * 1000;

const PASSWORD_RESET_RESPONSE_MESSAGE =
  "Si el correo existe y está habilitado, enviaremos un enlace para restablecer la contraseña.";

const EMAIL_VALIDATION_RESPONSE_MESSAGE =
  "Si el correo existe y está pendiente de validación, enviaremos un enlace para validar la cuenta.";

const REGISTER_RESPONSE_MESSAGE =
  "Cuenta creada correctamente. Te enviamos un enlace para validar tu correo antes de iniciar sesión.";

const DEFAULT_REGISTER_ALLOWED_APPS: UserAppAccess[] = [
  USER_APPS.OPERATIVE_MOBILE,
];

type SafeUser = Omit<UserEntity, "password" | "sessionVersion">;

type ResolvedApplicationAccess = {
  permissionProfileId?: string;
  modules: PermissionProfileEntity["modules"];
  moduleLevels: PermissionProfileEntity["levels"];
  appPermissions: UserAppPermission[];
};

type SessionUser = SafeUser & ResolvedApplicationAccess;

export class AuthService {
  constructor(
    private readonly authRepository: AuthRepository,
    private readonly accountMailer: AccountMailer,
    private readonly webServiceUrl: string,
    private readonly permissionProfileRepository: PermissionProfileRepository,
    private readonly passwordHasher: PasswordHasher,
    private readonly tokenSigner: TokenSigner,
  ) {}

  async registerUser(user: RegisterUserDto): Promise<{
    message: string;
    usuario: SafeUser;
  }> {
    const userByCorreo = await this.authRepository.findByCorreo(user.correo);

    if (userByCorreo) {
      throw CustomError.badRequest("El correo ya está registrado");
    }

    const userByTelefono = await this.authRepository.findByTelefono(
      user.telefono,
    );

    if (userByTelefono) {
      throw CustomError.badRequest("El teléfono ya está registrado");
    }

    const hashedPassword = this.passwordHasher.hash(user.password);

    const usuario = await this.authRepository.register({
      ...user,
      allowedApps: DEFAULT_REGISTER_ALLOWED_APPS,
      appPermissions: [],
      emailValidated: false,
      password: hashedPassword,
    });

    await this.sendEmailValidationLink(usuario.id, usuario.correo);

    return {
      message: REGISTER_RESPONSE_MESSAGE,
      usuario: this.toSafeUser(usuario),
    };
  }

  async loginCorreo(
    correo: string,
    password: string,
    app: UserAppAccess,
  ): Promise<{
    token: unknown;
    usuario: SessionUser;
  }> {
    const usuario = await this.authRepository.findByCorreo(correo);

    if (!usuario) {
      throw CustomError.unauthorized("Credenciales incorrectas");
    }

    const validPassword = this.passwordHasher.compare(password, usuario.password);

    if (!validPassword) {
      throw CustomError.unauthorized("Credenciales incorrectas");
    }

    validateUserStatus(usuario);
    validateApplicationAccess(usuario, app);

    const safeUser = await this.resolveApplicationUser(usuario, app);

    const token = await this.tokenSigner.generateToken({
      id: usuario.id,
      app,
      sv: usuario.sessionVersion,
    });

    if (!token) {
      throw CustomError.internalServer("No se pudo generar el token");
    }

    return {
      token,
      usuario: safeUser,
    };
  }

  async loginTelefono(
    telefono: string,
    password: string,
    app: UserAppAccess,
  ): Promise<{
    token: unknown;
    usuario: SessionUser;
  }> {
    const usuario = await this.authRepository.findByTelefono(telefono);

    if (!usuario) {
      throw CustomError.unauthorized("Credenciales incorrectas");
    }

    const validPassword = this.passwordHasher.compare(password, usuario.password);

    if (!validPassword) {
      throw CustomError.unauthorized("Credenciales incorrectas");
    }

    validateUserStatus(usuario);
    validateApplicationAccess(usuario, app);

    const safeUser = await this.resolveApplicationUser(usuario, app);

    const token = await this.tokenSigner.generateToken({
      id: usuario.id,
      app,
      sv: usuario.sessionVersion,
    });

    if (!token) {
      throw CustomError.internalServer("No se pudo generar el token");
    }

    return {
      token,
      usuario: safeUser,
    };
  }

  async renewToken(
    id: string,
    app: UserAppAccess,
  ): Promise<{
    token: unknown;
    usuario: SafeUser;
  }> {
    const usuario = await this.authRepository.findById(id);

    if (!usuario) {
      throw CustomError.unauthorized("Usuario no encontrado");
    }

    validateUserStatus(usuario);
    validateApplicationAccess(usuario, app);

    const safeUser = await this.resolveApplicationUser(usuario, app);

    const token = await this.tokenSigner.generateToken({
      id: usuario.id,
      app,
      sv: usuario.sessionVersion,
    });

    if (!token) {
      throw CustomError.internalServer("No se pudo generar el token");
    }

    return {
      token,
      usuario: safeUser,
    };
  }

  async forgotPassword(forgotPasswordDto: ForgotPasswordDto): Promise<{
    message: string;
  }> {
    const usuario = await this.authRepository.findByCorreo(
      forgotPasswordDto.correo,
    );

    if (!usuario || !usuario.estado) {
      return {
        message: PASSWORD_RESET_RESPONSE_MESSAGE,
      };
    }

    const rawToken = crypto.randomBytes(32).toString("hex");

    const tokenHash = this.hashResetToken(rawToken);

    const expiresAt = new Date(Date.now() + PASSWORD_RESET_WINDOW_MS);

    await this.authRepository.savePasswordResetToken(
      usuario.id,
      tokenHash,
      expiresAt,
    );

    const baseUrl = this.webServiceUrl.replace(/\/+$/, "");

    const link = `${baseUrl}/reset-password/${rawToken}`;

    await this.deliver(() =>
      this.accountMailer.sendPasswordReset({
        to: usuario.correo,
        name: usuario.nombre,
        url: link,
        ttlMs: PASSWORD_RESET_WINDOW_MS,
      }),
    );

    return {
      message: PASSWORD_RESET_RESPONSE_MESSAGE,
    };
  }

  async resetPassword(resetPasswordDto: ResetPasswordDto): Promise<{
    message: string;
  }> {
    const tokenHash = this.hashResetToken(resetPasswordDto.token);

    const usuario =
      await this.authRepository.getUserByPasswordResetToken(tokenHash);

    if (!usuario) {
      throw CustomError.unauthorized(
        "El enlace de recuperación es inválido o expiró",
      );
    }

    const passwordHash = this.passwordHasher.hash(resetPasswordDto.newPassword);

    await this.authRepository.resetPassword(usuario.id, passwordHash);

    return {
      message:
        "Tu contraseña se actualizó correctamente. Ya puedes iniciar sesión.",
    };
  }

  async getResetPasswordPage(token: string): Promise<{
    statusCode: number;
    html: string;
  }> {
    if (!token) {
      return {
        statusCode: 400,
        html: resetPasswordExpiredHtml(),
      };
    }

    const usuario = await this.authRepository.getUserByPasswordResetToken(
      this.hashResetToken(token),
    );

    if (!usuario) {
      return {
        statusCode: 400,
        html: resetPasswordExpiredHtml(),
      };
    }

    const submitUrl =
      `${this.webServiceUrl.replace(/\/+$/, "")}` + "/api/auth/reset-password";

    return {
      statusCode: 200,
      html: resetPasswordPageHtml(token, submitUrl),
    };
  }

  async sendEmailValidationLink(
    userId: string,
    correo: string,
  ): Promise<boolean> {
    const rawToken = crypto.randomBytes(32).toString("hex");

    const tokenHash = this.hashEmailValidationToken(rawToken);

    const expiresAt = new Date(Date.now() + EMAIL_VALIDATION_WINDOW_MS);

    await this.authRepository.saveEmailValidationToken(
      userId,
      tokenHash,
      expiresAt,
    );

    const baseUrl = this.webServiceUrl.replace(/\/+$/, "");

    const link = `${baseUrl}/api/auth/validate-email/${rawToken}`;

    await this.deliver(() =>
      this.accountMailer.sendEmailValidation({
        to: correo,
        url: link,
        ttlMs: EMAIL_VALIDATION_WINDOW_MS,
      }),
    );

    return true;
  }

  async validateEmail(token: string): Promise<UserEntity> {
    const tokenHash = this.hashEmailValidationToken(token);

    const usuario =
      await this.authRepository.getUserByEmailValidationToken(tokenHash);

    if (!usuario) {
      throw CustomError.unauthorized("Token inválido, expirado o ya utilizado");
    }

    return this.authRepository.consumeEmailValidationToken(usuario.id);
  }

  async resendValidationEmail(
    resendValidationEmailDto: ResendValidationEmailDto,
  ): Promise<{
    message: string;
  }> {
    const usuario = await this.authRepository.findByCorreo(
      resendValidationEmailDto.correo,
    );

    if (!usuario || !usuario.estado || usuario.emailValidated) {
      return {
        message: EMAIL_VALIDATION_RESPONSE_MESSAGE,
      };
    }

    await this.sendEmailValidationLink(usuario.id, usuario.correo);

    return {
      message: EMAIL_VALIDATION_RESPONSE_MESSAGE,
    };
  }

  private async resolveApplicationUser(
    usuario: UserEntity,
    app: UserAppAccess,
  ): Promise<SessionUser> {
    const resolvedAccess = await this.resolveApplicationPermissions(
      usuario,
      app,
    );

    const safeUser = this.toSafeUser(usuario);

    return {
      ...safeUser,
      ...resolvedAccess,
    };
  }

  private async resolveApplicationPermissions(
    usuario: UserEntity,
    app: UserAppAccess,
  ): Promise<ResolvedApplicationAccess> {
    const assignment = usuario.appPermissions.find(
      (permission) => permission.app === app,
    );

    if (assignment) {
      return this.resolveAssignedProfile(assignment, app);
    }

    if (app === USER_APPS.OPERATIVE_MOBILE) {
      return {
        permissionProfileId: undefined,
        modules: [],
        moduleLevels: {},
        appPermissions: [],
      };
    }

    throw CustomError.forbidden(
      "No tienes un perfil de permisos asignado para esta aplicación",
    );
  }

  private async resolveAssignedProfile(
    assignment: UserAppPermission,
    app: UserAppAccess,
  ): Promise<ResolvedApplicationAccess> {
    const profile = await this.permissionProfileRepository.findById(
      assignment.permissionProfileId,
    );

    if (!profile || !profile.estado) {
      throw CustomError.forbidden(
        "El perfil de permisos asignado no existe o está inactivo",
      );
    }

    if (profile.app !== app) {
      throw CustomError.forbidden(
        "El perfil de permisos no pertenece a esta aplicación",
      );
    }

    return {
      permissionProfileId: profile.id,
      modules: [...profile.modules],
      moduleLevels: { ...profile.levels },
      appPermissions: [
        {
          app,
          permissionProfileId: profile.id,
        },
      ],
    };
  }

  private toSafeUser(usuario: UserEntity): SafeUser {
    const { password: _password, sessionVersion: _sessionVersion, ...safeUser } = usuario;

    return safeUser;
  }

  /** The mailer already logged the failure; the client only learns that it was not sent. */
  private async deliver(send: () => Promise<void>): Promise<void> {
    try {
      await send();
    } catch {
      throw CustomError.internalServer("No se pudo enviar el correo");
    }
  }

  private hashResetToken(token: string): string {
    return crypto.createHash("sha256").update(token).digest("hex");
  }

  private hashEmailValidationToken(token: string): string {
    return crypto.createHash("sha256").update(token).digest("hex");
  }
}
