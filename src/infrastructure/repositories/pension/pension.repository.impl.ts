import { PensionDatasource } from "../../../domain/datasources/pension/pension.datasource";
import { PensionEntity } from "../../../domain/entities/pension/pension.entity";
import { PensionRepository } from "../../../domain/repositories/pension/pension.repository";

export class PensionRepositoryImpl implements PensionRepository {
    constructor(private readonly pensionDatasource: PensionDatasource) {}

    create(pension: Omit<PensionEntity, "id">): Promise<PensionEntity> {
        return this.pensionDatasource.create(pension);
    }

    findById(id: string): Promise<PensionEntity | null> {
        return this.pensionDatasource.findById(id);
    }

    getAll(): Promise<PensionEntity[]> {
        return this.pensionDatasource.getAll();
    }

    getByProject(proyectoId: string): Promise<PensionEntity[]> {
        return this.pensionDatasource.getByProject(proyectoId);
    }

    update(
        id: string,
        pension: Partial<Omit<PensionEntity, "id">>,
        expectedUpdatedAt?: number,
    ): Promise<PensionEntity | null> {
        return this.pensionDatasource.update(id, pension, expectedUpdatedAt);
    }

    delete(id: string): Promise<PensionEntity | null> {
        return this.pensionDatasource.delete(id);
    }

    cancel(input: {
        id: string;
        cancelledBy: string;
        reason: string;
        cancelledAt: number;
    }): Promise<PensionEntity | null> {
        return this.pensionDatasource.cancel(input);
    }
}