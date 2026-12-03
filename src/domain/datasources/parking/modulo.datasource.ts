import type { ModuleSubmoduleDto } from "../../dtos/parking/module-submodule.dto";
import { ModuloEntity, ModuloSubmodulo } from "../../entities/parking/modulo.entity";

export interface ModuloFilters {
  proyecto?: string;
  /** Only these parkings (the user's scope). */
  proyectos?: string[];
  /** Any of these types. */
  tipos?: ModuloEntity["tipo"][];
  estado?: boolean;
}

export abstract class ModuloDatasource {
  abstract create(modulo: Omit<ModuloEntity, "id">): Promise<ModuloEntity>;
  abstract findById(id: string): Promise<ModuloEntity | null>;
  abstract findByIdentificador(identificador: string): Promise<ModuloEntity | null>;
  abstract getAll(): Promise<ModuloEntity[]>;
  abstract getFiltered(filters: ModuloFilters): Promise<ModuloEntity[]>;
  abstract getByProyecto(proyectoId: string): Promise<ModuloEntity[]>;
  abstract update(
    id: string,
    modulo: Partial<Omit<ModuloEntity, "id">>,
  ): Promise<ModuloEntity | null>;
  abstract getSubmodulos(id: string): Promise<ModuloSubmodulo[] | null>;
  abstract addSubmodulo(
    id: string,
    submodulo: ModuleSubmoduleDto,
  ): Promise<ModuloSubmodulo | null>;
  abstract updateSubmodulo(
    id: string,
    submoduloId: string,
    submodulo: ModuleSubmoduleDto,
  ): Promise<ModuloSubmodulo | null>;
  abstract deleteSubmodulo(id: string, submoduloId: string): Promise<ModuloEntity | null>;
  abstract delete(id: string): Promise<ModuloEntity | null>;
}
