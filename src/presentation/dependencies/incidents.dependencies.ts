import { OperationalIncidentService } from "../../application/services/incidents/operational-incident.service";
import { buildOperationalIncidentRepository } from "./repositories.dependencies";

// Incidents are opened from services, workers and controllers; any module that wires
// one of them imports this file so the facade knows how to build its repository.
OperationalIncidentService.configure(buildOperationalIncidentRepository);
