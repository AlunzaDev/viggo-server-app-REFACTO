import { Request, Response } from "express";
import { ErrorService } from "../../helpers/error.service";
import { parseApiError } from "@alunzadev/viggo-contracts/api";
import { PAYLOAD_TOO_LARGE, TOO_MANY_REQUESTS } from "../../../domain/errors/http-error-codes";
import { LocalProjectsService } from "../../../application/services/local-projects/local-projects.service";

type LocalProjectAuthRequest = Request & {
  uid?: string;
  usuario?: {
    id?: string;
    nombre?: string;
    apellido?: string;
  };
};

const localErrorCode = (status: number): string => {
  if (status === 413) return PAYLOAD_TOO_LARGE;
  if (status === 429) return TOO_MANY_REQUESTS;
  return parseApiError({}, status).code;
};

const localErrorMessage = (error: unknown): string =>
  typeof error === "string" ? error : parseApiError(error, 503).message;

export class LocalProjectsController {
  constructor(private readonly service: LocalProjectsService) {}

  getSnapshot = async (req: Request, res: Response) => {
    try {
      const projectId = String(req.params.projectId ?? "").trim();
      if (!projectId) return ErrorService.send(res, 400, "projectId es requerido", "BAD_REQUEST");

      const result = await this.service.getSnapshot({
        projectId,
        from: req.query.from ? String(req.query.from) : undefined,
        to: req.query.to ? String(req.query.to) : undefined,
      });

      if (result.status === "missing-project") {
        return ErrorService.send(res, 404, "Proyecto no encontrado", "NOT_FOUND");
      }
      if (result.status === "missing-local-url") {
        return ErrorService.send(res, 409, "El proyecto no tiene localApiBaseUrl configurado", "CONFLICT");
      }
      if (result.status === "local-error") {
        return ErrorService.send(res, result.localStatus, localErrorMessage(result.error), localErrorCode(result.localStatus), {
          localStatus: result.localStatus,
          ...(typeof result.error === "string" ? {} : { localError: result.error }),
        });
      }

      return res.status(200).json({
        project: result.project,
        snapshot: result.snapshot,
      });
    } catch (_error) {
      return ErrorService.handleApiError(
        new Error("No se pudo conectar con la instalacion local de este proyecto"),
        res,
      );
    }
  };

  getHeartbeat = async (req: Request, res: Response) => {
    try {
      const projectId = String(req.params.projectId ?? "").trim();
      if (!projectId) return ErrorService.send(res, 400, "projectId es requerido", "BAD_REQUEST");

      const result = await this.service.getHeartbeat(projectId);

      if (result.status === "missing-project") {
        return ErrorService.send(res, 404, "Proyecto no encontrado", "NOT_FOUND");
      }

      if (result.status === "ok") {
        return res.status(200).json(result.data);
      }

      const statusCode = result.snapshot
        ? 200
        : result.status === "missing-local-url"
          ? 409
          : 503;

      if (result.snapshot) {
        return res.status(statusCode).json({
          ...result.snapshot,
          liveError: result.error ?? "No se pudo consultar el estado en vivo",
        });
      }

      const liveError = result.error ?? "No se pudo consultar el estado en vivo";
      return ErrorService.send(res, statusCode, localErrorMessage(liveError), localErrorCode(statusCode), {
        mode: "unavailable",
        snapshot: null,
        liveError,
      });
    } catch (_error) {
      return ErrorService.handleApiError(
        new Error("No se pudo obtener el heartbeat de este proyecto"),
        res,
      );
    }
  };

  approveDeviceBinding = async (req: Request, res: Response) => {
    return this.resolveDeviceBinding(req, res, "approve");
  };

  rejectDeviceBinding = async (req: Request, res: Response) => {
    return this.resolveDeviceBinding(req, res, "reject");
  };

  private async resolveDeviceBinding(
    req: Request,
    res: Response,
    action: "approve" | "reject",
  ) {
    try {
      const projectId = String(req.params.projectId ?? "").trim();
      const moduleId = String(req.params.moduleId ?? "").trim();
      if (!projectId) return ErrorService.send(res, 400, "projectId es requerido", "BAD_REQUEST");
      if (!moduleId) return ErrorService.send(res, 400, "moduleId es requerido", "BAD_REQUEST");

      const authReq = req as LocalProjectAuthRequest;
      const userName = [
        authReq.usuario?.nombre,
        authReq.usuario?.apellido,
      ]
        .filter(Boolean)
        .join(" ")
        .trim();

      const body = req.body as {
        fingerprint?: unknown;
        notes?: unknown;
      };

      const result =
        action === "approve"
          ? await this.service.approveDeviceBinding({
              projectId,
              moduleId,
              fingerprint:
                typeof body.fingerprint === "string"
                  ? body.fingerprint.trim()
                  : undefined,
              resolvedByUserId: authReq.uid ?? authReq.usuario?.id ?? "",
              resolvedByUserName: userName || "Administrativo",
              notes:
                typeof body.notes === "string"
                  ? body.notes.trim()
                  : "Aprobado desde Administrativo",
            })
          : await this.service.rejectDeviceBinding({
              projectId,
              moduleId,
              fingerprint:
                typeof body.fingerprint === "string"
                  ? body.fingerprint.trim()
                  : undefined,
              resolvedByUserId: authReq.uid ?? authReq.usuario?.id ?? "",
              resolvedByUserName: userName || "Administrativo",
              notes:
                typeof body.notes === "string"
                  ? body.notes.trim()
                  : "Rechazado desde Administrativo",
            });

      if (result.status === "missing-project") {
        return ErrorService.send(res, 404, "Proyecto no encontrado", "NOT_FOUND");
      }
      if (result.status === "missing-local-url") {
        return ErrorService.send(res, 409, "El proyecto no tiene localApiBaseUrl configurado", "CONFLICT");
      }
      if (result.status === "local-error") {
        return ErrorService.send(res, result.localStatus, localErrorMessage(result.error), localErrorCode(result.localStatus), {
          localStatus: result.localStatus,
          ...(typeof result.error === "string" ? {} : { localError: result.error }),
        });
      }

      return res.status(200).json(result);
    } catch (_error) {
      return ErrorService.handleApiError(
        new Error("No se pudo resolver la vinculacion en la instalacion local"),
        res,
      );
    }
  }
}
