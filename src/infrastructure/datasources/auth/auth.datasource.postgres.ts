import { PostgresDatabase } from "../../../data/postgres";
import { AuthDatasource } from "../../../domain/datasources/auth/auth.datasource";
import { UserEntity } from "../../../domain/entities/auth/user.entity";
import { CustomError } from "../../../domain/errors/custom.error";
import { isUuid } from "../postgres/prisma-errors";
import { createUser, findUser } from "./user.datasource.postgres";
import { usuarioInclude, toUserEntity } from "./user.prisma-mapper";

export class AuthPostgresDatasource extends AuthDatasource {
  private get usuarios() {
    return PostgresDatabase.client.usuario;
  }

  register(user: Omit<UserEntity, "id">): Promise<UserEntity> {
    return createUser(user);
  }

  findByCorreo(correo: string): Promise<UserEntity | null> {
    return findUser({ correo: correo.trim().toLowerCase() });
  }

  findByTelefono(telefono: string): Promise<UserEntity | null> {
    return findUser({ telefono });
  }

  findById(id: string): Promise<UserEntity | null> {
    return isUuid(id) ? findUser({ id }) : Promise.resolve(null);
  }

  async updatePassword(id: string, password: string): Promise<UserEntity | null> {
    if (!(await this.updateUser(id, { password }))) return null;
    return findUser({ id });
  }

  async savePasswordResetToken(userId: string, tokenHash: string, expiresAt: Date): Promise<void> {
    const updated = await this.updateUser(userId, {
      passwordResetTokenHash: tokenHash,
      passwordResetExpiresAt: expiresAt,
    });
    if (!updated) throw CustomError.notFound("Usuario no encontrado");
  }

  async getUserByPasswordResetToken(tokenHash: string): Promise<UserEntity | null> {
    const row = await this.usuarios.findFirst({
      where: { passwordResetTokenHash: tokenHash, passwordResetExpiresAt: { gt: new Date() } },
      include: usuarioInclude,
    });
    return row ? toUserEntity(row) : null;
  }

  async resetPassword(userId: string, passwordHash: string): Promise<void> {
    const updated = await this.updateUser(userId, {
      password: passwordHash,
      passwordResetTokenHash: null,
      passwordResetExpiresAt: null,
    });
    if (!updated) throw CustomError.notFound("Usuario no encontrado");
  }

  async saveEmailValidationToken(userId: string, tokenHash: string, expiresAt: Date): Promise<void> {
    const updated = await this.updateUser(userId, {
      emailValidationTokenHash: tokenHash,
      emailValidationExpiresAt: expiresAt,
      emailValidated: false,
    });
    if (!updated) throw CustomError.notFound("Usuario no encontrado");
  }

  async getUserByEmailValidationToken(tokenHash: string): Promise<UserEntity | null> {
    const row = await this.usuarios.findFirst({
      where: {
        emailValidationTokenHash: tokenHash,
        emailValidationExpiresAt: { gt: new Date() },
        emailValidated: false,
      },
      include: usuarioInclude,
    });
    return row ? toUserEntity(row) : null;
  }

  async consumeEmailValidationToken(userId: string): Promise<UserEntity> {
    // Conditional update: only one request can consume the token.
    const { count } = isUuid(userId)
      ? await this.usuarios.updateMany({
          where: { id: userId, emailValidated: false },
          data: { emailValidated: true, emailValidationTokenHash: null, emailValidationExpiresAt: null },
        })
      : { count: 0 };

    const usuario = count ? await findUser({ id: userId }) : null;
    if (!usuario) throw CustomError.unauthorized("Token inválido, expirado o ya utilizado");
    return usuario;
  }

  /** Updates columns of an existing user; false if the user does not exist. */
  private async updateUser(
    id: string,
    data: Parameters<typeof PostgresDatabase.client.usuario.updateMany>[0]["data"],
  ): Promise<boolean> {
    if (!isUuid(id)) return false;
    // A new password revokes every token issued before it.
    if (data.password !== undefined) data = { ...data, sessionVersion: { increment: 1 } };
    const { count } = await this.usuarios.updateMany({ where: { id }, data });
    return count > 0;
  }
}
