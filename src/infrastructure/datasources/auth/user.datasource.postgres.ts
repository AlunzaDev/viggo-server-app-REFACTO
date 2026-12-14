import { PostgresDatabase } from "../../../data/postgres";
import type { Prisma } from "../../../generated/prisma/client";
import { UserDatasource } from "../../../domain/datasources/auth/user.datasource";
import { UserEntity } from "../../../domain/entities/auth/user.entity";
import { CustomError } from "../../../domain/errors/custom.error";
import { deleteManagedUserImage } from "../../../config/plugins/user-image.plugin";
import { isUuid, versionedErrors, versionedWhere, withPrismaErrors } from "../postgres/prisma-errors";
import {
  toAppPermissionRows,
  toParkingRows,
  toUserEntity,
  toUserScalars,
  usuarioInclude,
} from "./user.prisma-mapper";

const invalidReference = CustomError.badRequest(
  "Un estacionamiento o perfil de permisos asignado no existe",
);
const usuarioInUse = CustomError.conflict(
  "No se puede eliminar el usuario porque tiene pagos, pensiones u otros registros asociados",
);

/** Writes scalars plus parkings/appPermissions (replaced as a whole when provided). */
export const writeUser = async (
  tx: Prisma.TransactionClient,
  id: string,
  usuario: Partial<Omit<UserEntity, "id">>,
  expectedUpdatedAt?: number,
) => {
  if (usuario.parkings !== undefined) {
    await tx.usuarioParking.deleteMany({ where: { usuarioId: id } });
    await tx.usuarioParking.createMany({
      data: toParkingRows(usuario.parkings).map((row) => ({ ...row, usuarioId: id })),
    });
  }
  if (usuario.appPermissions !== undefined) {
    await tx.usuarioAppPermission.deleteMany({ where: { usuarioId: id } });
    await tx.usuarioAppPermission.createMany({
      data: toAppPermissionRows(usuario.appPermissions).map((row) => ({ ...row, usuarioId: id })),
    });
  }
  // A new password revokes every token issued before it.
  const sessionVersion = usuario.password !== undefined ? { increment: 1 } : undefined;
  return tx.usuario.update({ where: versionedWhere(id, expectedUpdatedAt), data: { ...toUserScalars(usuario), sessionVersion }, include: usuarioInclude });
};

export const createUser = (usuario: Omit<UserEntity, "id">) =>
  withPrismaErrors(
    () =>
      PostgresDatabase.client.usuario.create({
        data: {
          ...toUserScalars(usuario),
          nombre: usuario.nombre,
          apellido: usuario.apellido,
          correo: usuario.correo.trim().toLowerCase(),
          telefono: usuario.telefono,
          password: usuario.password,
          parkings: { create: toParkingRows(usuario.parkings ?? []) },
          appPermissions: { create: toAppPermissionRows(usuario.appPermissions ?? []) },
        },
        include: usuarioInclude,
      }),
    { foreignKey: invalidReference },
  ).then(toUserEntity);

export const findUser = async (where: Prisma.UsuarioWhereUniqueInput) => {
  const row = await PostgresDatabase.client.usuario.findUnique({ where, include: usuarioInclude });
  return row ? toUserEntity(row) : null;
};

export class UserPostgresDatasource extends UserDatasource {
  async create(usuario: Omit<UserEntity, "id">): Promise<UserEntity> {
    try {
      return await createUser(usuario);
    } catch (error) {
      deleteManagedUserImage(usuario.img);
      throw error;
    }
  }

  findById(id: string): Promise<UserEntity | null> {
    return isUuid(id) ? findUser({ id }) : Promise.resolve(null);
  }

  findByCorreo(correo: string): Promise<UserEntity | null> {
    return findUser({ correo: correo.trim().toLowerCase() });
  }

  findByTelefono(telefono: string): Promise<UserEntity | null> {
    return findUser({ telefono });
  }

  async getAll(): Promise<UserEntity[]> {
    const rows = await PostgresDatabase.client.usuario.findMany({
      include: usuarioInclude,
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    });
    return rows.map(toUserEntity);
  }

  async update(id: string, usuario: Partial<Omit<UserEntity, "id">>, expectedUpdatedAt?: number): Promise<UserEntity | null> {
    const existing = isUuid(id)
      ? await PostgresDatabase.client.usuario.findUnique({ where: { id }, select: { img: true } })
      : null;

    if (!existing) {
      deleteManagedUserImage(usuario.img);
      return null;
    }

    const previousImage = existing.img.trim();
    const nextImage = typeof usuario.img === "string" ? usuario.img.trim() : undefined;

    try {
      const row = await withPrismaErrors(
        () => PostgresDatabase.client.$transaction((tx) => writeUser(tx, id, usuario, expectedUpdatedAt)),
        { foreignKey: invalidReference, ...versionedErrors(expectedUpdatedAt) },
      );

      if (nextImage !== undefined && nextImage !== previousImage) {
        deleteManagedUserImage(previousImage);
      }

      return toUserEntity(row);
    } catch (error) {
      if (nextImage && nextImage !== previousImage) {
        deleteManagedUserImage(nextImage);
      }
      throw error;
    }
  }

  async delete(id: string): Promise<UserEntity | null> {
    if (!isUuid(id)) return null;

    const usuario = await findUser({ id });
    if (!usuario) return null;

    await withPrismaErrors(() => PostgresDatabase.client.usuario.delete({ where: { id } }), {
      foreignKey: usuarioInUse,
    });
    deleteManagedUserImage(String(usuario.img ?? ""));
    return usuario;
  }
}
