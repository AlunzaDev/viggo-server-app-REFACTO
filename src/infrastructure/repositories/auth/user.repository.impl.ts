import { UserDatasource } from "../../../domain/datasources/auth/user.datasource";
import { UserEntity } from "../../../domain/entities/auth/user.entity";
import { UserRepository } from "../../../domain/repositories/auth/user.repository";

export class UserRepositoryImpl implements UserRepository {
  constructor(private readonly userDatasource: UserDatasource) {}

  create(usuario: Omit<UserEntity, "id">): Promise<UserEntity> {
    return this.userDatasource.create(usuario);
  }

  findById(id: string): Promise<UserEntity | null> {
    return this.userDatasource.findById(id);
  }

  findByCorreo(correo: string): Promise<UserEntity | null> {
    return this.userDatasource.findByCorreo(correo);
  }

  findByTelefono(telefono: string): Promise<UserEntity | null> {
    return this.userDatasource.findByTelefono(telefono);
  }

  getAll(): Promise<UserEntity[]> {
    return this.userDatasource.getAll();
  }

  update(
    id: string,
    usuario: Partial<Omit<UserEntity, "id">>,
    expectedUpdatedAt?: number,
  ): Promise<UserEntity | null> {
    return this.userDatasource.update(id, usuario, expectedUpdatedAt);
  }

  delete(id: string): Promise<UserEntity | null> {
    return this.userDatasource.delete(id);
  }
}
