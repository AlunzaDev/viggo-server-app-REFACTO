import type { ModuleSubmoduleDto } from "../../dtos/parking/module-submodule.dto";
import { ModuleEntity, ModuleSubmodule } from "../../entities/parking/module.entity";

export interface ModuleFilters {
  proyecto?: string;
  /** Only these parkings (the user's scope). */
  proyectos?: string[];
  /** Any of these types. */
  tipos?: ModuleEntity["tipo"][];
  estado?: boolean;
}

export abstract class ModuleDatasource {
  abstract create(modulo: Omit<ModuleEntity, "id">): Promise<ModuleEntity>;
  abstract findById(id: string): Promise<ModuleEntity | null>;
  abstract findByIdentificador(identificador: string): Promise<ModuleEntity | null>;
  abstract getAll(): Promise<ModuleEntity[]>;
  abstract getFiltered(filters: ModuleFilters): Promise<ModuleEntity[]>;
  abstract getByProject(proyectoId: string): Promise<ModuleEntity[]>;
  abstract update(
    id: string,
    modulo: Partial<Omit<ModuleEntity, "id">>,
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
  abstract deleteSubmodule(id: string, submoduloId: string): Promise<ModuleEntity | null>;
  abstract delete(id: string): Promise<ModuleEntity | null>;
}
