import { ProjectEntity } from "../../entities/parking/project.entity";

export type CreateProjectResult = {
    proyecto: ProjectEntity;
    installationLinkToken: string;
};

export type ProjectInstallationLinkTokenResult = {
    proyecto: ProjectEntity;
    installationLinkToken: string;
};

export abstract class ProjectDatasource {
    abstract create(proyecto: Omit<ProjectEntity, "id">): Promise<CreateProjectResult>;
    abstract getInstallationLinkToken(id: string): Promise<ProjectInstallationLinkTokenResult | null>;
    abstract regenerateInstallationLinkToken(id: string): Promise<ProjectInstallationLinkTokenResult | null>;
    abstract findById(id: string): Promise<ProjectEntity | null>;
    abstract findByIdentificador(identificador: string): Promise<ProjectEntity | null>;
    abstract getAll(): Promise<ProjectEntity[]>;
    abstract update(
        id: string,
        proyecto: Partial<Omit<ProjectEntity, "id">>,
        expectedUpdatedAt?: number,
    ): Promise<ProjectEntity | null>;
    abstract delete(id: string): Promise<ProjectEntity | null>;
}
