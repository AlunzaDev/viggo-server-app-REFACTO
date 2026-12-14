import type { PensionPassEntity } from "../../../domain/entities/pension/pension-pass.entity";
import type { ProjectRepository } from "../../../domain/repositories/parking/project.repository";
import type { PensionRepository } from "../../../domain/repositories/pension/pension.repository";

export type MobilePensionPass = PensionPassEntity & { pensionNombre: string; proyecto: string; proyectoNombre: string };
export type PensionPassPresenter = (passes: PensionPassEntity[]) => Promise<PensionPassEntity[]>;

/** The app shows each pass with its pension and parking names; they are read once per pension, not once per pass. */
export const describePensionPassesForMobile = (pensions: PensionRepository, projects: ProjectRepository) =>
  async (passes: PensionPassEntity[]): Promise<MobilePensionPass[]> => {
    const names = new Map<string, Promise<{ pensionNombre: string; proyecto: string; proyectoNombre: string }>>();
    const namesOf = (pensionId: string) => {
      if (!names.has(pensionId)) {
        names.set(pensionId, (async () => {
          const pension = await pensions.findById(pensionId);
          const project = pension ? await projects.findById(pension.proyecto) : null;
          return { pensionNombre: pension?.nombre ?? "", proyecto: pension?.proyecto ?? "", proyectoNombre: project?.nombre ?? "" };
        })());
      }
      return names.get(pensionId)!;
    };
    return Promise.all(passes.map(async (pass) => ({ ...pass, ...(await namesOf(pass.pension)) })));
  };
