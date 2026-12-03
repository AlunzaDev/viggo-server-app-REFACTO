import { Request, Response } from "express";
import { MOBILE_OPERATION_STATUSES } from "../../../domain/datasources/mobile/mobile-operation.datasource";
import type { MobileOperationRepository } from "../../../domain/repositories/mobile/mobile-operation.repository";
import { ErrorService } from "../../helpers/error.service";
import { CustomError } from "../../../domain/errors/custom.error";
import { OperationalIncidentService } from "../../../application/services/incidents/operational-incident.service";

const validStatuses = new Set<string>(MOBILE_OPERATION_STATUSES);

export class MobileOperationAdminController {
  constructor(private readonly operations: MobileOperationRepository) {}

  list = async (req: Request, res: Response) => {
    try {
      const page = Math.max(1, Number(req.query.page) || 1);
      const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 25));
      const status = String(req.query.status ?? "dead_letter").trim();
      const type = String(req.query.type ?? "").trim();
      const proyectoId = String(req.query.proyectoId ?? "").trim();
      const installationId = String(req.query.installationId ?? "").trim();
      if (status && !validStatuses.has(status)) {
        throw CustomError.badRequest("status invalido");
      }
      const { total, operations } = await this.operations.list(
        { status, type, proyectoId, installationId },
        { page, limit },
      );
      if (status === "dead_letter") {
        await Promise.all(operations.map((operation) =>
          OperationalIncidentService.open({
            incidentKey: `mobile-operation-dead-letter:${operation.operationId}`,
            type: "MOBILE_OPERATION_DEAD_LETTER",
            severity: operation.type === "APPLY_TICKET_PAYMENT" ? "critical" : "warning",
            source: "admin-mobile-operations",
            projectId: String(operation.proyectoId ?? ""),
            installationId: String(operation.installationId ?? ""),
            operationId: String(operation.operationId ?? ""),
            message: `Operacion movil en dead_letter: ${operation.type}`,
            metadata: {
              attempts: operation.attempts,
              maxAttempts: operation.maxAttempts,
              error: operation.error,
            },
          }),
        ));
      }
      return res.status(200).json({
        total,
        page,
        limit,
        totalPages: Math.max(1, Math.ceil(total / limit)),
        operations,
      });
    } catch (error) {
      return ErrorService.handleApiError(error, res);
    }
  };

  reactivate = async (req: Request, res: Response) => {
    try {
      const operationId = String(req.params.operationId ?? "").trim();
      const operation = await this.operations.reactivate(operationId, Date.now());
      if (!operation) {
        throw CustomError.notFound("Operacion no encontrada o no reactivable");
      }
      await OperationalIncidentService.resolve(`mobile-operation-dead-letter:${operation.operationId}`);
      return res.status(200).json({ operation });
    } catch (error) {
      return ErrorService.handleApiError(error, res);
    }
  };
}
