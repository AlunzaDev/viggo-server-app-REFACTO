import { UserEntity } from "../../entities/auth/user.entity";

export abstract class UserRepository {
  abstract create(usuario: Omit<UserEntity, "id">): Promise<UserEntity>;
  abstract findById(id: string): Promise<UserEntity | null>;
  abstract findByCorreo(correo: string): Promise<UserEntity | null>;
  abstract findByTelefono(telefono: string): Promise<UserEntity | null>;
  abstract getAll(): Promise<UserEntity[]>;
  abstract update(
    id: string,
    usuario: Partial<Omit<UserEntity, "id">>,
    expectedUpdatedAt?: number,
  ): Promise<UserEntity | null>;
  abstract delete(id: string): Promise<UserEntity | null>;
}
