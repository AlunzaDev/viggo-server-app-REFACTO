import { ModuloFilters } from "../../datasources/parking/modulo.datasource";
import type { ModuleSubmoduleDto } from "../../dtos/parking/module-submodule.dto";
import {
  ModuloCreateValues,
  ModuloEntity,
  ModuloSubmodulo,
  ModuloUpdateValues,
} from "../../entities/parking/modulo.entity";

export abstract class ModuloRepository {
  abstract create(modulo: ModuloCreateValues): Promise<ModuloEntity>;
  abstract findById(id: string): Promise<ModuloEntity | null>;
  abstract findByIdentificador(
    identificador: string,
  ): Promise<ModuloEntity | null>;
  abstract getAll(): Promise<ModuloEntity[]>;
  abstract getFiltered(filters: ModuloFilters): Promise<ModuloEntity[]>;
  abstract getByProyecto(proyectoId: string): Promise<ModuloEntity[]>;
  abstract update(
    id: string,
    modulo: ModuloUpdateValues,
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
  abstract deleteSubmodulo(
    id: string,
    submoduloId: string,
  ): Promise<ModuloEntity | null>;
  abstract delete(id: string): Promise<ModuloEntity | null>;
}
