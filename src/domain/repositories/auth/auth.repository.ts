import { UserEntity } from "../../entities/auth/user.entity";

export abstract class AuthRepository {
  abstract register(user: Omit<UserEntity, "id">): Promise<UserEntity>;
  abstract findByCorreo(correo: string): Promise<UserEntity | null>;
  abstract findByTelefono(telefono: string): Promise<UserEntity | null>;
  abstract findById(id: string): Promise<UserEntity | null>;
  abstract updatePassword(
    id: string,
    password: string,
  ): Promise<UserEntity | null>;
  abstract savePasswordResetToken(
    userId: string,
    tokenHash: string,
    expiresAt: Date,
  ): Promise<void>;

  abstract getUserByPasswordResetToken(
    tokenHash: string,
  ): Promise<UserEntity | null>;

  abstract resetPassword(userId: string, passwordHash: string): Promise<void>;

  abstract saveEmailValidationToken(
    userId: string,
    tokenHash: string,
    expiresAt: Date,
  ): Promise<void>;

  abstract getUserByEmailValidationToken(
    tokenHash: string,
  ): Promise<UserEntity | null>;

  abstract consumeEmailValidationToken(userId: string): Promise<UserEntity>;
}
