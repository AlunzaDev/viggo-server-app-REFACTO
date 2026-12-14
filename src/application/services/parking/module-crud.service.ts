import type { ModuleSubmoduleDto } from "../../../domain/dtos/parking/module-submodule.dto";
import type { ModuleListQueryDto } from "../../../domain/dtos/parking/module-list-query.dto";
import { canAccessProject, type ProjectAccess } from "../../../domain/entities/auth/project-access";
import {
  ModuleCreateValues,
  ModuleEntity,
  ModuleSubmodule,
  ModuleUpdateValues,
} from "../../../domain/entities/parking/module.entity";
import { CustomError } from "../../../domain/errors/custom.error";
import { ModuleRepository } from "../../../domain/repositories/parking/module.repository";
import { ProjectRepository } from "../../../domain/repositories/parking/project.repository";

/** Lowercase without accents, so "nandu" finds "Ñandú". */
const normalizeText = (value: string) =>
  value.normalize("NFD").replace(/[̀-ͯ]/g, "").trim().toLowerCase();

/**
 * The device catalog of each parking. Every operation receives the user's access and only
 * touches modules of parkings the user can see.
 */
export class ModuleCrudService {
  constructor(
    private readonly moduleRepository: ModuleRepository,
    private readonly projectRepository: ProjectRepository,
  ) {}

  async createModule(modulo: ModuleCreateValues, access: ProjectAccess): Promise<ModuleEntity> {
    this.ensureAccess(access, modulo.proyecto);
    const proyecto = await this.projectRepository.findById(modulo.proyecto);
    if (!proyecto) throw CustomError.badRequest("El proyecto asociado no existe");

    const moduleExists = await this.moduleRepository.findByIdentificador(modulo.identificador);
    if (moduleExists) throw CustomError.badRequest(`El modulo con identificador '${modulo.identificador}' ya existe`);

    return this.moduleRepository.create(modulo);
  }

  /** Modules of the user's parkings that match the filters and the free text. */
  async listModules(query: ModuleListQueryDto, access: ProjectAccess): Promise<ModuleEntity[]> {
    if (query.proyecto) {
      this.ensureAccess(access, query.proyecto);
      const proyecto = await this.projectRepository.findById(query.proyecto);
      if (!proyecto) throw CustomError.notFound("Proyecto no encontrado");
    }
    const modulos = await this.moduleRepository.getFiltered({
      proyecto: query.proyecto,
      proyectos: access.all ? undefined : access.allowed,
      tipos: query.tipos,
      estado: query.estado,
    });
    if (!query.search) return modulos;
    const search = normalizeText(query.search);
    return modulos.filter((modulo) =>
      [modulo.nombre, modulo.identificador, modulo.ip ?? "", modulo.mac ?? "", modulo.ubicacion ?? "", modulo.descripcion ?? "", modulo.tipo]
        .some((value) => normalizeText(String(value ?? "")).includes(search)),
    );
  }

  /** A module of a parking the user can see (404 if it does not exist, 403 if not theirs). */
  async getModuleById(id: string, access: ProjectAccess): Promise<ModuleEntity> {
    const modulo = await this.moduleRepository.findById(id);
    if (!modulo) throw CustomError.notFound("Modulo no encontrado");
    this.ensureAccess(access, modulo.proyecto);
    return modulo;
  }

  async getModuleByIdentificador(identificador: string, access: ProjectAccess): Promise<ModuleEntity> {
    const modulo = await this.moduleRepository.findByIdentificador(identificador);
    if (!modulo) throw CustomError.notFound("Modulo no encontrado");
    this.ensureAccess(access, modulo.proyecto);
    return modulo;
  }

  async getModulesByProject(proyectoId: string, access: ProjectAccess): Promise<ModuleEntity[]> {
    this.ensureAccess(access, proyectoId);
    const proyecto = await this.projectRepository.findById(proyectoId);
    if (!proyecto) throw CustomError.notFound("Proyecto no encontrado");
    return this.moduleRepository.getByProject(proyectoId);
  }

  async updateModule(id: string, modulo: ModuleUpdateValues, access: ProjectAccess, expectedUpdatedAt?: number): Promise<ModuleEntity> {
    const current = await this.getModuleById(id, access);
    // Moving it is allowed only to a parking the user also sees.
    if (modulo.proyecto) this.ensureAccess(access, modulo.proyecto);

    if (modulo.proyecto && modulo.proyecto !== current.proyecto) {
      const proyecto = await this.projectRepository.findById(modulo.proyecto);
      if (!proyecto) throw CustomError.badRequest("El proyecto asociado no existe");
    }

    if (modulo.identificador && modulo.identificador !== current.identificador) {
      const duplicate = await this.moduleRepository.findByIdentificador(modulo.identificador);
      if (duplicate && duplicate.id !== id) throw CustomError.badRequest(`El modulo con identificador '${modulo.identificador}' ya existe`);
    }

    const updated = await this.moduleRepository.update(id, modulo, expectedUpdatedAt);
    if (!updated) throw CustomError.notFound("Modulo no encontrado");
    return updated;
  }

  async updateModuleStatus(id: string, estado: boolean, access: ProjectAccess): Promise<ModuleEntity> {
    await this.getModuleById(id, access);
    const updated = await this.moduleRepository.update(id, { estado });
    if (!updated) throw CustomError.notFound("Modulo no encontrado");
    return updated;
  }

  async getSubmodules(id: string, access: ProjectAccess): Promise<ModuleSubmodule[]> {
    await this.getModuleById(id, access);
    const submodulos = await this.moduleRepository.getSubmodules(id);
    if (!submodulos) throw CustomError.notFound("Modulo no encontrado");
    return submodulos;
  }

  async addSubmodule(id: string, submodulo: ModuleSubmoduleDto, access: ProjectAccess): Promise<ModuleSubmodule> {
    await this.getModuleById(id, access);
    const created = await this.moduleRepository.addSubmodule(id, submodulo);
    if (!created) throw CustomError.notFound("Modulo no encontrado");
    return created;
  }

  async updateSubmodule(id: string, submoduloId: string, submodulo: ModuleSubmoduleDto, access: ProjectAccess, expectedUpdatedAt?: number): Promise<ModuleSubmodule> {
    await this.getModuleById(id, access);
    const updated = await this.moduleRepository.updateSubmodule(id, submoduloId, submodulo, expectedUpdatedAt);
    if (!updated) throw CustomError.notFound("Submodulo no encontrado");
    return updated;
  }

  async deleteSubmodule(id: string, submoduloId: string, access: ProjectAccess): Promise<ModuleEntity> {
    await this.getModuleById(id, access);
    const updated = await this.moduleRepository.deleteSubmodule(id, submoduloId);
    if (!updated) throw CustomError.notFound("Submodulo no encontrado");
    return updated;
  }

  async deleteModule(id: string, access: ProjectAccess): Promise<ModuleEntity> {
    await this.getModuleById(id, access);
    const deleted = await this.moduleRepository.delete(id);
    if (!deleted) throw CustomError.notFound("Modulo no encontrado");
    return deleted;
  }

  private ensureAccess(access: ProjectAccess, projectId: string) {
    if (!canAccessProject(access, projectId)) throw CustomError.forbidden("Acceso denegado");
  }
}
