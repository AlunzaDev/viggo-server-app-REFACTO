import {
  ModuleDatasource,
  ModuleFilters,
} from "../../../domain/datasources/parking/module.datasource";
import type { ModuleSubmoduleDto } from "../../../domain/dtos/parking/module-submodule.dto";
import { ModuleEntity } from "../../../domain/entities/parking/module.entity";
import { ModuleRepository } from "../../../domain/repositories/parking/module.repository";

export class ModuleRepositoryImpl implements ModuleRepository {
  constructor(private readonly datasource: ModuleDatasource) {}

  create(modulo: Omit<ModuleEntity, "id">) { return this.datasource.create(modulo); }
  findById(id: string) { return this.datasource.findById(id); }
  findByIdentificador(identificador: string) { return this.datasource.findByIdentificador(identificador); }
  getAll() { return this.datasource.getAll(); }
  getFiltered(filters: ModuleFilters) { return this.datasource.getFiltered(filters); }
  getByProject(proyectoId: string) { return this.datasource.getByProject(proyectoId); }
  update(id: string, modulo: Partial<Omit<ModuleEntity, "id">>, expectedUpdatedAt?: number) {
    return this.datasource.update(id, modulo, expectedUpdatedAt);
  }
  getSubmodules(id: string) { return this.datasource.getSubmodules(id); }
  addSubmodule(id: string, submodulo: ModuleSubmoduleDto) {
    return this.datasource.addSubmodule(id, submodulo);
  }
  updateSubmodule(
    id: string,
    submoduloId: string,
    submodulo: ModuleSubmoduleDto,
    expectedUpdatedAt?: number,
  ) {
    return this.datasource.updateSubmodule(id, submoduloId, submodulo, expectedUpdatedAt);
  }
  deleteSubmodule(id: string, submoduloId: string) {
    return this.datasource.deleteSubmodule(id, submoduloId);
  }
  delete(id: string) { return this.datasource.delete(id); }
}
