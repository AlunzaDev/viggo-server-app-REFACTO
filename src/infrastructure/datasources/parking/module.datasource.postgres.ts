import { PostgresDatabase } from "../../../data/postgres";
import { ModuleDatasource, type ModuleFilters } from "../../../domain/datasources/parking/module.datasource";
import type { ModuleSubmoduleDto } from "../../../domain/dtos/parking/module-submodule.dto";
import type { ModuleEntity, ModuleSubmodule } from "../../../domain/entities/parking/module.entity";
import { CustomError } from "../../../domain/errors/custom.error";
import { UniqueConstraintError } from "../../../domain/errors/unique-constraint.error";
import { isUuid, translatePrismaError, versionedErrors, versionedWhere, withPrismaErrors } from "../postgres/prisma-errors";
import {
  fromCoordinates,
  moduloInclude,
  toModuleEntity,
  toRemoteSupportData,
  toSubmoduleData,
} from "./module.prisma-mapper";

type ModuleInput = Partial<Omit<ModuleEntity, "id">>;

const invalidProject = CustomError.badRequest("El proyecto asociado no existe");
const duplicatedSubmodule = () => CustomError.badRequest("Ya existe un submodulo con ese identificador");

// Device binding/runtime fields are a mirror written from OPERATIVO heartbeats (sync), not here.
const toModuleScalars = (modulo: ModuleInput) => ({
  proyectoId: modulo.proyecto,
  nombre: modulo.nombre,
  tipo: modulo.tipo,
  estado: modulo.estado,
  identificador: modulo.identificador,
  ip: modulo.ip,
  mac: modulo.mac,
  ubicacion: modulo.ubicacion,
  ...fromCoordinates(modulo.coordinates),
  descripcion: modulo.descripcion,
});

const ensureProjectId = (proyectoId: string | undefined) => {
  if (proyectoId !== undefined && !isUuid(proyectoId)) throw invalidProject;
};

export class ModulePostgresDatasource extends ModuleDatasource {
  private get modulos() {
    return PostgresDatabase.client.modulo;
  }

  private async findEntity(id: string): Promise<ModuleEntity | null> {
    if (!isUuid(id)) return null;
    const row = await this.modulos.findUnique({ where: { id }, include: moduloInclude });
    return row ? toModuleEntity(row) : null;
  }

  private async requireModule(id: string): Promise<void> {
    const exists = isUuid(id) && (await this.modulos.count({ where: { id } })) > 0;
    if (!exists) throw CustomError.notFound("Modulo no encontrado");
  }

  async create(modulo: Omit<ModuleEntity, "id">): Promise<ModuleEntity> {
    ensureProjectId(modulo.proyecto);
    // Read back afterwards: an `include` on a nested write runs its relation queries in
    // parallel on the transaction's single connection, which pg@9 will reject (#12).
    const { id } = await withPrismaErrors(
      () =>
        this.modulos.create({
          data: {
            ...toModuleScalars(modulo),
            proyectoId: modulo.proyecto,
            nombre: modulo.nombre,
            tipo: modulo.tipo,
            identificador: modulo.identificador,
            submodulos: {
              create: (modulo.submodulos ?? []).map((submodulo, position) => ({
                ...toSubmoduleData(submodulo),
                position,
              })),
            },
            ...(modulo.remoteSupport ? { remoteSupport: { create: toRemoteSupportData(modulo.remoteSupport) } } : {}),
          },
          select: { id: true },
        }),
      { foreignKey: invalidProject },
    );
    return (await this.findEntity(id))!;
  }

  findById(id: string): Promise<ModuleEntity | null> {
    return this.findEntity(id);
  }

  async findByIdentificador(identificador: string): Promise<ModuleEntity | null> {
    const row = await this.modulos.findUnique({ where: { identificador }, include: moduloInclude });
    return row ? toModuleEntity(row) : null;
  }

  async getAll(): Promise<ModuleEntity[]> {
    return this.getFiltered({});
  }

  async getFiltered(filters: ModuleFilters): Promise<ModuleEntity[]> {
    if (filters.proyecto !== undefined && filters.proyecto !== "" && !isUuid(filters.proyecto)) return [];
    const proyectos = filters.proyectos?.filter(isUuid);
    if (proyectos && !proyectos.length) return [];
    const rows = await this.modulos.findMany({
      where: {
        AND: [
          filters.proyecto ? { proyectoId: filters.proyecto } : {},
          proyectos ? { proyectoId: { in: proyectos } } : {},
        ],
        ...(filters.tipos?.length ? { tipo: { in: filters.tipos } } : {}),
        ...(typeof filters.estado === "boolean" ? { estado: filters.estado } : {}),
      },
      include: moduloInclude,
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    });
    return rows.map(toModuleEntity);
  }

  getByProject(proyectoId: string): Promise<ModuleEntity[]> {
    return isUuid(proyectoId) ? this.getFiltered({ proyecto: proyectoId }) : Promise.resolve([]);
  }

  async update(id: string, modulo: ModuleInput, expectedUpdatedAt?: number): Promise<ModuleEntity | null> {
    if (!isUuid(id)) return null;
    ensureProjectId(modulo.proyecto);
    if ((await this.modulos.count({ where: { id } })) === 0) return null;

    await withPrismaErrors(
      () =>
        PostgresDatabase.client.$transaction(async (tx) => {
          if (modulo.remoteSupport === null) {
            await tx.moduloRemoteSupport.deleteMany({ where: { moduloId: id } });
          } else if (modulo.remoteSupport) {
            const data = toRemoteSupportData(modulo.remoteSupport);
            await tx.moduloRemoteSupport.upsert({ where: { moduloId: id }, create: { moduloId: id, ...data }, update: data });
          }
          if (modulo.submodulos !== undefined) {
            await tx.submodulo.deleteMany({ where: { moduloId: id } });
            await tx.submodulo.createMany({
              data: modulo.submodulos.map((submodulo, position) => ({ ...toSubmoduleData(submodulo), moduloId: id, position })),
            });
          }
          await tx.modulo.update({ where: versionedWhere(id, expectedUpdatedAt), data: toModuleScalars(modulo) });
        }),
      { foreignKey: invalidProject, ...versionedErrors(expectedUpdatedAt) },
    );
    // Read outside the transaction (see create).
    return this.findEntity(id);
  }

  async getSubmodules(id: string): Promise<ModuleSubmodule[] | null> {
    return (await this.findEntity(id))?.submodulos ?? null;
  }

  async addSubmodule(id: string, submodulo: ModuleSubmoduleDto): Promise<ModuleSubmodule | null> {
    await this.requireModule(id);
    const data = toSubmoduleData(submodulo);

    try {
      await PostgresDatabase.client.$transaction(async (tx) => {
        const last = await tx.submodulo.aggregate({ where: { moduloId: id }, _max: { position: true } });
        await tx.submodulo.create({ data: { ...data, moduloId: id, position: (last._max.position ?? -1) + 1 } });
      });
    } catch (error) {
      const translated = translatePrismaError(error);
      throw translated instanceof UniqueConstraintError ? duplicatedSubmodule() : translated;
    }

    const modulo = await this.findEntity(id);
    return modulo?.submodulos.find((item) => item.submoduloId === data.submoduloId) ?? null;
  }

  async updateSubmodule(
    id: string,
    submoduloId: string,
    submodulo: ModuleSubmoduleDto,
    expectedUpdatedAt?: number,
  ): Promise<ModuleSubmodule | null> {
    await this.requireModule(id);
    const current = await PostgresDatabase.client.submodulo.findUnique({
      where: { moduloId_submoduloId: { moduloId: id, submoduloId } },
      select: { id: true },
    });
    if (!current) throw CustomError.notFound("Submodulo no encontrado");

    const nextSubmoduleId = submodulo.submoduloId || submoduloId;
    try {
      await PostgresDatabase.client.submodulo.update({
        where: versionedWhere(current.id, expectedUpdatedAt),
        data: toSubmoduleData({ ...submodulo, submoduloId: nextSubmoduleId }),
      });
    } catch (error) {
      const translated = translatePrismaError(error, versionedErrors(expectedUpdatedAt));
      throw translated instanceof UniqueConstraintError ? duplicatedSubmodule() : translated;
    }

    const modulo = await this.findEntity(id);
    return modulo?.submodulos.find((item) => item.submoduloId === nextSubmoduleId) ?? null;
  }

  async deleteSubmodule(id: string, submoduloId: string): Promise<ModuleEntity | null> {
    await this.requireModule(id);
    const { count } = await PostgresDatabase.client.submodulo.deleteMany({ where: { moduloId: id, submoduloId } });
    if (count === 0) throw CustomError.notFound("Submodulo no encontrado");
    return this.findEntity(id);
  }

  async delete(id: string): Promise<ModuleEntity | null> {
    const modulo = await this.findEntity(id);
    if (!modulo) return null;
    await this.modulos.delete({ where: { id } });
    return modulo;
  }
}
