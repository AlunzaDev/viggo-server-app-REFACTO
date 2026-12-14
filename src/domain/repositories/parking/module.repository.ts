import { ModuleFilters } from "../../datasources/parking/module.datasource";
import type { ModuleSubmoduleDto } from "../../dtos/parking/module-submodule.dto";
import {
  ModuleCreateValues,
  ModuleEntity,
  ModuleSubmodule,
  ModuleUpdateValues,
} from "../../entities/parking/module.entity";

export abstract class ModuleRepository {
  abstract create(modulo: ModuleCreateValues): Promise<ModuleEntity>;
  abstract findById(id: string): Promise<ModuleEntity | null>;
  abstract findByIdentificador(
    identificador: string,
  ): Promise<ModuleEntity | null>;
  abstract getAll(): Promise<ModuleEntity[]>;
  abstract getFiltered(filters: ModuleFilters): Promise<ModuleEntity[]>;
  abstract getByProject(proyectoId: string): Promise<ModuleEntity[]>;
  abstract update(
    id: string,
    modulo: ModuleUpdateValues,
    expectedUpdatedAt?: number,
  ): Promise<ModuleEntity | null>;
  abstract getSubmodules(id: string): Promise<ModuleSubmodule[] | null>;
  abstract addSubmodule(
    id: string,
    submodulo: ModuleSubmoduleDto,
  ): Promise<ModuleSubmodule | null>;
  abstract updateSubmodule(
    id: string,
    submoduloId: string,
    submodulo: ModuleSubmoduleDto,
    expectedUpdatedAt?: number,
  ): Promise<ModuleSubmodule | null>;
  abstract deleteSubmodule(
    id: string,
    submoduloId: string,
  ): Promise<ModuleEntity | null>;
  abstract delete(id: string): Promise<ModuleEntity | null>;
}
