import type { OperationalIncidentInput } from "../../../domain/datasources/incidents/operational-incident.datasource";
import type { OperationalIncidentRepository } from "../../../domain/repositories/incidents/operational-incident.repository";

// Static facade: incidents are opened/resolved from many places (sync, health,
// workers). presentation/dependencies registers how to build the repository; it is
// built lazily on first use so this module has no load-order needs.
export class OperationalIncidentService {
  private static repositoryFactory?: () => OperationalIncidentRepository;
  private static repositoryInstance?: OperationalIncidentRepository;

  static configure(factory: () => OperationalIncidentRepository) {
    this.repositoryFactory = factory;
    this.repositoryInstance = undefined;
  }

  private static get repository(): OperationalIncidentRepository {
    if (this.repositoryInstance) return this.repositoryInstance;
    if (!this.repositoryFactory) throw new Error("OperationalIncidentService is not configured");
    return (this.repositoryInstance = this.repositoryFactory());
  }

  static async open(input: OperationalIncidentInput) {
    return this.repository.open(input, Date.now());
  }

  static async resolve(incidentKey: string) {
    return this.repository.resolve(incidentKey, Date.now());
  }
}
