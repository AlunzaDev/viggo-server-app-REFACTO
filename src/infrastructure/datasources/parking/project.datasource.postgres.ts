import { createHash, randomBytes } from "node:crypto";
import { PostgresDatabase } from "../../../data/postgres";
import type { Prisma } from "../../../generated/prisma/client";
import {
  ProjectDatasource,
  type CreateProjectResult,
  type ProjectInstallationLinkTokenResult,
} from "../../../domain/datasources/parking/project.datasource";
import { ProjectEntity } from "../../../domain/entities/parking/project.entity";
import { CustomError } from "../../../domain/errors/custom.error";
import { deleteManagedProjectImage } from "../../../config/plugins/project-image.plugin";
import {
  decryptInstallationLinkToken,
  encryptInstallationLinkToken,
} from "../../../config/plugins/installation-link-token-crypto.plugin";
import { isUuid, translatePrismaError, versionedErrors, versionedWhere, withPrismaErrors } from "../postgres/prisma-errors";

const proyectoInclude = { remoteSupport: true } satisfies Prisma.ProyectoInclude;
type ProjectRow = Prisma.ProyectoGetPayload<{ include: typeof proyectoInclude }>;

type ProjectInput = Partial<Omit<ProjectEntity, "id">> & {
  remoteSupport?: (ProjectEntity["remoteSupport"] & { updatedAt?: Date }) | null;
};

const createInstallationLinkToken = (codigoProyecto?: string) => {
  const prefix = codigoProyecto ? `viggo-${codigoProyecto}` : "viggo-project";
  return `${prefix}-${randomBytes(18).toString("base64url")}`;
};

const hashInstallationLinkToken = (token: string) =>
  createHash("sha256").update(token).digest("hex");

const toProjectEntity = (row: ProjectRow) =>
  ProjectEntity.fromObject({
    id: row.id,
    nombre: row.nombre,
    coordinates: row.coordinates,
    ciudad: row.ciudad,
    direccion: row.direccion,
    identificador: row.identificador,
    codigoProyecto: row.codigoProyecto,
    serverIp: row.serverIp,
    serverMac: row.serverMac,
    localApiBaseUrl: row.localApiBaseUrl,
    paymentProvider: row.paymentProvider,
    externalParkingId: row.externalParkingId,
    paymentProviderId: row.paymentProviderId ?? undefined,
    remoteSupport: row.remoteSupport,
    img: row.img,
    descripcion: row.descripcion,
    zonaHoraria: row.zonaHoraria,
    capacidad: row.capacidad,
    estado: row.estado,
    updatedAt: row.updatedAt,
  });

const toProjectScalars = (proyecto: ProjectInput) => ({
  nombre: proyecto.nombre,
  coordinates: proyecto.coordinates as Prisma.InputJsonValue | undefined,
  ciudad: proyecto.ciudad,
  direccion: proyecto.direccion,
  identificador: proyecto.identificador,
  serverIp: proyecto.serverIp,
  serverMac: proyecto.serverMac?.trim().toUpperCase(),
  localApiBaseUrl: proyecto.localApiBaseUrl,
  paymentProvider: proyecto.paymentProvider,
  externalParkingId: proyecto.externalParkingId,
  paymentProviderId: proyecto.paymentProviderId,
  img: proyecto.img,
  descripcion: proyecto.descripcion,
  zonaHoraria: proyecto.zonaHoraria,
  capacidad: proyecto.capacidad,
  estado: proyecto.estado,
});

const toRemoteSupportData = (remoteSupport: NonNullable<ProjectInput["remoteSupport"]>) => ({
  provider: remoteSupport.provider,
  enabled: remoteSupport.enabled,
  baseUrl: remoteSupport.baseUrl ?? "",
  groupId: remoteSupport.groupId ?? "",
  updatedAt: remoteSupport.updatedAt ?? new Date(),
});

/** next_free_project_code() raises this when 0001..9999 are all taken. */
const translateCodeExhausted = (error: unknown) =>
  error instanceof Error && /project_code_exhausted/.test(error.message)
    ? CustomError.conflict(
        "Ya no quedan códigos de proyecto libres (0001 a 9999). Elimina un proyecto que no se use para liberar uno.",
        undefined,
        "PROJECT_CODE_EXHAUSTED",
      )
    : error;

const proyectoInUse = CustomError.conflict(
  "No se puede eliminar el proyecto porque tiene módulos, pensiones, pagos u otros registros asociados",
);

export class ProjectPostgresDatasource extends ProjectDatasource {
  private get proyectos() {
    return PostgresDatabase.client.proyecto;
  }

  async create(proyecto: Omit<ProjectEntity, "id">): Promise<CreateProjectResult> {
    const input = proyecto as ProjectInput;
    try {
      return await PostgresDatabase.client.$transaction(async (tx) => {
        const created = await tx.proyecto.create({
          data: {
            ...toProjectScalars(input),
            nombre: proyecto.nombre,
            coordinates: proyecto.coordinates as Prisma.InputJsonValue,
            ciudad: proyecto.ciudad,
            identificador: proyecto.identificador,
            // Explicit codes are kept (imports); otherwise the database assigns the first free one.
            ...(proyecto.codigoProyecto ? { codigoProyecto: proyecto.codigoProyecto } : {}),
            ...(input.remoteSupport ? { remoteSupport: { create: toRemoteSupportData(input.remoteSupport) } } : {}),
          },
        });

        // The token embeds the code, which is only known after the insert.
        const installationLinkToken = createInstallationLinkToken(created.codigoProyecto);
        const row = await tx.proyecto.update({
          where: { id: created.id },
          data: {
            installationLinkTokenHash: hashInstallationLinkToken(installationLinkToken),
            installationLinkTokenEncrypted: encryptInstallationLinkToken(installationLinkToken),
            installationLinkTokenIssuedAt: new Date(),
          },
          include: proyectoInclude,
        });
        return { proyecto: toProjectEntity(row), installationLinkToken };
      });
    } catch (error) {
      deleteManagedProjectImage(proyecto.img);
      throw translateCodeExhausted(translatePrismaError(error));
    }
  }

  async getInstallationLinkToken(id: string): Promise<ProjectInstallationLinkTokenResult | null> {
    if (!isUuid(id)) return null;
    const row = await this.proyectos.findUnique({ where: { id }, include: proyectoInclude });
    if (!row) return null;

    return {
      proyecto: toProjectEntity(row),
      installationLinkToken: decryptInstallationLinkToken(row.installationLinkTokenEncrypted.trim()) || "",
    };
  }

  async regenerateInstallationLinkToken(id: string): Promise<ProjectInstallationLinkTokenResult | null> {
    if (!isUuid(id)) return null;
    const existing = await this.proyectos.findUnique({ where: { id }, select: { codigoProyecto: true } });
    if (!existing) return null;

    const installationLinkToken = createInstallationLinkToken(existing.codigoProyecto);
    const row = await this.proyectos.update({
      where: { id },
      data: {
        installationLinkTokenHash: hashInstallationLinkToken(installationLinkToken),
        installationLinkTokenEncrypted: encryptInstallationLinkToken(installationLinkToken),
        installationLinkTokenIssuedAt: new Date(),
      },
      include: proyectoInclude,
    });
    return { proyecto: toProjectEntity(row), installationLinkToken };
  }

  async findById(id: string): Promise<ProjectEntity | null> {
    if (!isUuid(id)) return null;
    const row = await this.proyectos.findUnique({ where: { id }, include: proyectoInclude });
    return row ? toProjectEntity(row) : null;
  }

  async findByIdentificador(identificador: string): Promise<ProjectEntity | null> {
    const row = await this.proyectos.findUnique({ where: { identificador }, include: proyectoInclude });
    return row ? toProjectEntity(row) : null;
  }

  async getAll(): Promise<ProjectEntity[]> {
    const rows = await this.proyectos.findMany({
      include: proyectoInclude,
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    });
    return rows.map(toProjectEntity);
  }

  async update(id: string, proyecto: Partial<Omit<ProjectEntity, "id">>, expectedUpdatedAt?: number): Promise<ProjectEntity | null> {
    const input = proyecto as ProjectInput;
    const existing = isUuid(id)
      ? await this.proyectos.findUnique({ where: { id }, select: { img: true } })
      : null;
    if (!existing) {
      deleteManagedProjectImage(proyecto.img);
      return null;
    }

    const previousImage = existing.img.trim();
    const nextImage = typeof proyecto.img === "string" ? proyecto.img.trim() : undefined;

    try {
      const row = await withPrismaErrors(() =>
        PostgresDatabase.client.$transaction(async (tx) => {
          if (input.remoteSupport === null) {
            await tx.proyectoRemoteSupport.deleteMany({ where: { proyectoId: id } });
          } else if (input.remoteSupport) {
            const data = toRemoteSupportData(input.remoteSupport);
            await tx.proyectoRemoteSupport.upsert({
              where: { proyectoId: id },
              create: { proyectoId: id, ...data },
              update: data,
            });
          }
          return tx.proyecto.update({ where: versionedWhere(id, expectedUpdatedAt), data: toProjectScalars(input), include: proyectoInclude });
        }),
        versionedErrors(expectedUpdatedAt),
      );

      if (nextImage !== undefined && nextImage !== previousImage) {
        deleteManagedProjectImage(previousImage);
      }
      return toProjectEntity(row);
    } catch (error) {
      if (nextImage && nextImage !== previousImage) {
        deleteManagedProjectImage(nextImage);
      }
      throw error;
    }
  }

  async delete(id: string): Promise<ProjectEntity | null> {
    if (!isUuid(id)) return null;
    const row = await this.proyectos.findUnique({ where: { id }, include: proyectoInclude });
    if (!row) return null;

    await withPrismaErrors(() => this.proyectos.delete({ where: { id } }), { foreignKey: proyectoInUse });
    deleteManagedProjectImage(row.img);
    return toProjectEntity(row);
  }
}
