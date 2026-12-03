import { Request, Response } from "express";
import type { OperationalIncidentRepository } from "../../../domain/repositories/incidents/operational-incident.repository";
import { ErrorService } from "../../helpers/error.service";
import { CustomError } from "../../../domain/errors/custom.error";
import { OperationalIncidentService } from "../../../application/services/incidents/operational-incident.service";

const statuses = new Set(["open", "resolved"]);
const severities = new Set(["info", "warning", "critical"]);

export class OperationalIncidentController {
  constructor(private readonly incidents: OperationalIncidentRepository) {}

  list = async (req: Request, res: Response) => {
    try {
      const page = Math.max(1, Number(req.query.page) || 1);
      const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 25));
      const status = String(req.query.status ?? "open").trim();
      const severity = String(req.query.severity ?? "").trim();
      const type = String(req.query.type ?? "").trim();
      const projectId = String(req.query.projectId ?? "").trim();
      const installationId = String(req.query.installationId ?? "").trim();
      if (status && !statuses.has(status)) throw CustomError.badRequest("status invalido");
      if (severity && !severities.has(severity)) throw CustomError.badRequest("severity invalida");
      const { total, incidents } = await this.incidents.list(
        { status, severity, type, projectId, installationId },
        { page, limit },
      );
      return res.status(200).json({
        total,
        page,
        limit,
        totalPages: Math.max(1, Math.ceil(total / limit)),
        incidents,
      });
    } catch (error) {
      return ErrorService.handleApiError(error, res);
    }
  };

  resolve = async (req: Request, res: Response) => {
    try {
      const incidentKey = String(req.params.incidentKey ?? "").trim();
      const incident = await OperationalIncidentService.resolve(incidentKey);
      if (!incident) throw CustomError.notFound("Incidente no encontrado o ya resuelto");
      return res.status(200).json({ incident });
    } catch (error) {
      return ErrorService.handleApiError(error, res);
    }
  };
}
