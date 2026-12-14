import type { ParkingRateCopyDatasource } from "../../../domain/datasources/parking/parking-rate-copy.datasource";
import type {
  CreateProjectResult,
  ProjectInstallationLinkTokenResult,
} from "../../../domain/datasources/parking/project.datasource";
import type { ProjectListQueryDto } from "../../../domain/dtos/parking/project-list-query.dto";
import { canAccessProject, type ProjectAccess } from "../../../domain/entities/auth/project-access";
import { ProjectEntity } from "../../../domain/entities/parking/project.entity";
import { CustomError } from "../../../domain/errors/custom.error";
import { ProjectRepository } from "../../../domain/repositories/parking/project.repository";

/** Lowercase without accents, so "nunoa" finds "Ñuñoa". */
const normalizeText = (value: string) =>
  value.normalize("NFD").replace(/[̀-ͯ]/g, "").trim().toLowerCase();

/**
 * The parkings. Operations on one parking receive the user's access and refuse the parkings
 * the user does not see.
 */
export class ProjectService {
  constructor(
    private readonly projectRepository: ProjectRepository,
    private readonly parkingRates?: ParkingRateCopyDatasource,
  ) {}

  async createProject(proyecto: Omit<ProjectEntity, "id">): Promise<CreateProjectResult> {
    const projectExists = await this.projectRepository.findByIdentificador(proyecto.identificador);
    if (projectExists) throw CustomError.badRequest(`El proyecto con identificador '${proyecto.identificador}' ya existe`);
    return this.projectRepository.create(proyecto);
  }

  async getProjects(): Promise<ProjectEntity[]> {
    return this.projectRepository.getAll();
  }

  /** The user's parkings that match the filters and the free text. */
  async listProjects(query: ProjectListQueryDto, access: ProjectAccess): Promise<ProjectEntity[]> {
    let proyectos = (await this.projectRepository.getAll()).filter((proyecto) => canAccessProject(access, proyecto.id));
    if (query.estado !== undefined) proyectos = proyectos.filter((proyecto) => proyecto.estado === query.estado);
    if (query.ciudad) {
      const ciudad = normalizeText(query.ciudad);
      proyectos = proyectos.filter((proyecto) => normalizeText(proyecto.ciudad).includes(ciudad));
    }
    if (query.search) {
      const search = normalizeText(query.search);
      proyectos = proyectos.filter((proyecto) =>
        [proyecto.nombre, proyecto.identificador, proyecto.ciudad, proyecto.direccion ?? "", proyecto.descripcion ?? ""]
          .some((value) => normalizeText(String(value ?? "")).includes(search)),
      );
    }
    return proyectos;
  }

  async getProjectById(id: string, access?: ProjectAccess): Promise<ProjectEntity> {
    if (access) this.ensureAccess(access, id);
    const proyecto = await this.projectRepository.findById(id);
    if (!proyecto) throw CustomError.notFound("Proyecto no encontrado");
    return proyecto;
  }

  /** The rate the parking's OPERATIVO charges with (read-only copy) and its earlier versions. */
  async getParkingRate(id: string, access: ProjectAccess) {
    await this.getProjectById(id, access);
    const historial = this.parkingRates ? await this.parkingRates.listRates(id, 20) : [];
    return { tarifa: historial[0] ?? null, historial };
  }

  async getInstallationLinkToken(id: string, access: ProjectAccess): Promise<ProjectInstallationLinkTokenResult> {
    this.ensureAccess(access, id);
    const result = await this.projectRepository.getInstallationLinkToken(id);
    if (!result) throw CustomError.notFound("Proyecto no encontrado");
    if (!result.installationLinkToken) {
      throw CustomError.conflict(
        "Este proyecto no tiene un token visible guardado. Solo se conserva el hash del token anterior.",
        undefined,
        "INSTALLATION_TOKEN_NOT_VISIBLE",
      );
    }
    return result;
  }

  async regenerateInstallationLinkToken(id: string, access: ProjectAccess): Promise<ProjectInstallationLinkTokenResult> {
    this.ensureAccess(access, id);
    const result = await this.projectRepository.regenerateInstallationLinkToken(id);
    if (!result) throw CustomError.notFound("Proyecto no encontrado");
    return result;
  }

  async updateProject(id: string, proyecto: Partial<Omit<ProjectEntity, "id">>, access: ProjectAccess, expectedUpdatedAt?: number): Promise<ProjectEntity> {
    this.ensureAccess(access, id);
    const projectUpdated = await this.projectRepository.update(id, proyecto, expectedUpdatedAt);
    if (!projectUpdated) throw CustomError.notFound("Proyecto no encontrado");
    return projectUpdated;
  }

  async updateProjectStatus(id: string, estado: boolean, access: ProjectAccess): Promise<ProjectEntity> {
    return this.updateProject(id, { estado }, access);
  }

  async deleteProject(id: string, access: ProjectAccess): Promise<ProjectEntity> {
    this.ensureAccess(access, id);
    const projectDeleted = await this.projectRepository.delete(id);
    if (!projectDeleted) throw CustomError.notFound("Proyecto no encontrado");
    return projectDeleted;
  }

  private ensureAccess(access: ProjectAccess, projectId: string) {
    if (!canAccessProject(access, projectId)) throw CustomError.forbidden("Acceso denegado");
  }
}
