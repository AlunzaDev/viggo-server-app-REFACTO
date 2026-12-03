import { AuthDatasource } from "../../../domain/datasources/auth/auth.datasource";
import { UserEntity } from "../../../domain/entities/auth/user.entity";
import { AuthRepository } from "../../../domain/repositories/auth/auth.repository";

export class AuthRepositoryImpl implements AuthRepository {
  constructor(private readonly authDatasource: AuthDatasource) {}

  register(user: Omit<UserEntity, "id">): Promise<UserEntity> {
    return this.authDatasource.register(user);
  }

  findByCorreo(correo: string): Promise<UserEntity | null> {
    return this.authDatasource.findByCorreo(correo);
  }

  findByTelefono(telefono: string): Promise<UserEntity | null> {
    return this.authDatasource.findByTelefono(telefono);
  }

  findById(id: string): Promise<UserEntity | null> {
    return this.authDatasource.findById(id);
  }

  updatePassword(id: string, password: string): Promise<UserEntity | null> {
    return this.authDatasource.updatePassword(id, password);
  }
  savePasswordResetToken(
    userId: string,
    tokenHash: string,
    expiresAt: Date,
  ): Promise<void> {
    return this.authDatasource.savePasswordResetToken(
      userId,
      tokenHash,
      expiresAt,
    );
  }

  getUserByPasswordResetToken(
    tokenHash: string,
  ): Promise<UserEntity | null> {
    return this.authDatasource.getUserByPasswordResetToken(tokenHash);
  }

  resetPassword(userId: string, passwordHash: string): Promise<void> {
    return this.authDatasource.resetPassword(userId, passwordHash);
  }

  saveEmailValidationToken(
    userId: string,
    tokenHash: string,
    expiresAt: Date,
  ): Promise<void> {
    return this.authDatasource.saveEmailValidationToken(
      userId,
      tokenHash,
      expiresAt,
    );
  }

  getUserByEmailValidationToken(
    tokenHash: string,
  ): Promise<UserEntity | null> {
    return this.authDatasource.getUserByEmailValidationToken(tokenHash);
  }

  consumeEmailValidationToken(userId: string): Promise<UserEntity> {
    return this.authDatasource.consumeEmailValidationToken(userId);
  }
}
