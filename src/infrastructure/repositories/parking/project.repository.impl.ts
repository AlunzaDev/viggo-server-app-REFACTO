import {
    ProjectDatasource,
    type CreateProjectResult,
    type ProjectInstallationLinkTokenResult,
} from "../../../domain/datasources/parking/project.datasource";
import { ProjectEntity } from "../../../domain/entities/parking/project.entity";
import { ProjectRepository } from "../../../domain/repositories/parking/project.repository";

export class ProjectRepositoryImpl implements ProjectRepository {
    constructor(private readonly projectDatasource: ProjectDatasource) {}

    create(proyecto: Omit<ProjectEntity, "id">): Promise<CreateProjectResult> {
        return this.projectDatasource.create(proyecto);
    }

    getInstallationLinkToken(id: string): Promise<ProjectInstallationLinkTokenResult | null> {
        return this.projectDatasource.getInstallationLinkToken(id);
    }

    regenerateInstallationLinkToken(id: string): Promise<ProjectInstallationLinkTokenResult | null> {
        return this.projectDatasource.regenerateInstallationLinkToken(id);
    }

    findById(id: string): Promise<ProjectEntity | null> {
        return this.projectDatasource.findById(id);
    }

    findByIdentificador(identificador: string): Promise<ProjectEntity | null> {
        return this.projectDatasource.findByIdentificador(identificador);
    }

    getAll(): Promise<ProjectEntity[]> {
        return this.projectDatasource.getAll();
    }

    update(
        id: string,
        proyecto: Partial<Omit<ProjectEntity, "id">>,
    ): Promise<ProjectEntity | null> {
        return this.projectDatasource.update(id, proyecto);
    }

    delete(id: string): Promise<ProjectEntity | null> {
        return this.projectDatasource.delete(id);
    }
}
