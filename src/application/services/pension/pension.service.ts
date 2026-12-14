import { PensionEntity } from "../../../domain/entities/pension/pension.entity";
import { CustomError } from "../../../domain/errors/custom.error";
import { PensionRepository } from "../../../domain/repositories/pension/pension.repository";
import { ProjectRepository } from "../../../domain/repositories/parking/project.repository";

export class PensionService {
  constructor(
    private readonly pensionRepository: PensionRepository,
    private readonly projectRepository: ProjectRepository,
  ) {}

  async createPension(
    pension: Omit<PensionEntity, "id">,
  ): Promise<PensionEntity> {
    const proyecto = await this.projectRepository.findById(pension.proyecto);

    if (!proyecto) {
      throw CustomError.badRequest("El proyecto asociado no existe");
    }

    return this.pensionRepository.create(pension);
  }

  async getPensiones(): Promise<PensionEntity[]> {
    return this.pensionRepository.getAll();
  }

  async getPensionById(id: string): Promise<PensionEntity> {
    const pension = await this.pensionRepository.findById(id);

    if (!pension) {
      throw CustomError.notFound("Pension no encontrada");
    }

    return pension;
  }

  /** What the app may offer: active pensions of an active project, whoever asks. */
  async getOfferedPensionsByProject(proyectoId: string): Promise<PensionEntity[]> {
    const proyecto = await this.projectRepository.findById(proyectoId);
    if (!proyecto?.estado) {
      throw CustomError.notFound("Proyecto no encontrado");
    }
    return (await this.pensionRepository.getByProject(proyectoId)).filter((pension) => pension.estado);
  }

  async getOfferedPensionById(id: string): Promise<PensionEntity> {
    const pension = await this.pensionRepository.findById(id);
    const proyecto = pension?.estado ? await this.projectRepository.findById(pension.proyecto) : null;
    if (!pension || !proyecto?.estado) {
      throw CustomError.notFound("Pension no encontrada");
    }
    return pension;
  }

  async getPensionsByProject(proyectoId: string): Promise<PensionEntity[]> {
    const proyecto = await this.projectRepository.findById(proyectoId);

    if (!proyecto) {
      throw CustomError.notFound("Proyecto no encontrado");
    }

    return this.pensionRepository.getByProject(proyectoId);
  }

  async updatePension(
    id: string,
    pension: Partial<Omit<PensionEntity, "id">>,
    expectedUpdatedAt?: number,
  ): Promise<PensionEntity> {
    const pensionUpdated = await this.pensionRepository.update(id, pension, expectedUpdatedAt);

    if (!pensionUpdated) {
      throw CustomError.notFound("Pension no encontrada");
    }

    return pensionUpdated;
  }

  async updatePensionStatus(
    id: string,
    estado: boolean,
  ): Promise<PensionEntity> {
    const pensionUpdated = await this.pensionRepository.update(id, { estado });

    if (!pensionUpdated) {
      throw CustomError.notFound("Pension no encontrada");
    }

    return pensionUpdated;
  }

  async deletePension(id: string, cancelledBy: string, reason: string): Promise<PensionEntity> {
    const pension = await this.pensionRepository.cancel({
      id,
      cancelledBy,
      reason: reason.trim(),
      cancelledAt: Date.now(),
    });
    if (!pension) throw CustomError.notFound("Pension no encontrada o ya cancelada");
    return pension;
  }
}
