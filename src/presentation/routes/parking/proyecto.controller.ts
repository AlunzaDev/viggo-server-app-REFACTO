import { Request, Response } from "express";
import type { CreateProjectDto } from "../../../domain/dtos/parking/create-project.dto";
import type { ProjectListQueryDto } from "../../../domain/dtos/parking/project-list-query.dto";
import type { UpdateProjectDto } from "../../../domain/dtos/parking/update-project.dto";
import { ErrorService } from "../../helpers/error.service";
import { deleteManagedProjectImage } from "../../../config/plugins/project-image.plugin";
import { projectAccessFromRequest } from "../../middlewares";
import type { ProyectoService } from "../../../application/services/parking/proyecto.service";
import { toMobileParkingArea } from "../../../application/services/parking/mobile-parking-area.presenter";
import {
  buildPaginatedResponse,
  paginateArray,
  parsePaginationDateQuery,
} from "../../../application/services/shared/pagination-query";

/** HTTP for the parkings; the rules and the user's scope live in ProyectoService. */
export class ProyectoController {
  constructor(private readonly proyectos: ProyectoService) {}

  getParkingRate = async (req: Request, res: Response) => {
    try {
      return res.status(200).json(await this.proyectos.getParkingRate(String(req.params.id), projectAccessFromRequest(req)));
    } catch (error) {
      return ErrorService.handleApiError(error, res);
    }
  };

  createProyecto = async (req: Request, res: Response) => {
    try {
      const dto = req.body as CreateProjectDto;
      return res.status(201).json(await this.proyectos.createProyecto(dto));
    } catch (error) {
      // The uploaded image is not kept when the parking was not created.
      if (req.file?.filename) deleteManagedProjectImage(`/uploads/projects/${req.file.filename}`);
      return ErrorService.handleApiError(error, res);
    }
  };

  /** Without `page`/`limit` the whole list; with them, a page. */
  getProyectos = async (req: Request, res: Response) => {
    try {
      const query = req.query as unknown as ProjectListQueryDto;
      const { page, limit } = parsePaginationDateQuery(query);
      const proyectos = await this.proyectos.listProyectos({ estado: query.estado, ciudad: query.ciudad, search: query.search }, projectAccessFromRequest(req));
      if (query.page === undefined && query.limit === undefined) return res.status(200).json({ proyectos });
      return res.status(200).json(buildPaginatedResponse("proyectos", paginateArray(proyectos, page, limit), proyectos.length, page, limit));
    } catch (error) {
      return ErrorService.handleApiError(error, res);
    }
  };

  /** Catálogo mínimo para geodetección; no expone red, instalación ni soporte remoto. */
  getMobileParkingAreas = async (_req: Request, res: Response) => {
    try {
      const proyectos = (await this.proyectos.getProyectos()).filter((proyecto) => proyecto.estado).map(toMobileParkingArea);
      return res.status(200).json({ proyectos, total: proyectos.length });
    } catch (error) {
      return ErrorService.handleApiError(error, res);
    }
  };

  getProyectoById = async (req: Request, res: Response) => {
    try {
      return res.status(200).json({ proyecto: await this.proyectos.getProyectoById(String(req.params.id), projectAccessFromRequest(req)) });
    } catch (error) {
      return ErrorService.handleApiError(error, res);
    }
  };

  getInstallationLinkToken = async (req: Request, res: Response) => {
    try {
      return res.status(200).json(await this.proyectos.getInstallationLinkToken(String(req.params.id), projectAccessFromRequest(req)));
    } catch (error) {
      return ErrorService.handleApiError(error, res);
    }
  };

  regenerateInstallationLinkToken = async (req: Request, res: Response) => {
    try {
      return res.status(200).json(await this.proyectos.regenerateInstallationLinkToken(String(req.params.id), projectAccessFromRequest(req)));
    } catch (error) {
      return ErrorService.handleApiError(error, res);
    }
  };

  updateProyecto = async (req: Request, res: Response) => {
    try {
      const dto = req.body as UpdateProjectDto;
      return res.status(200).json({ proyecto: await this.proyectos.updateProyecto(String(req.params.id), dto, projectAccessFromRequest(req)) });
    } catch (error) {
      if (req.file?.filename) deleteManagedProjectImage(`/uploads/projects/${req.file.filename}`);
      return ErrorService.handleApiError(error, res);
    }
  };

  updateProyectoStatus = async (req: Request, res: Response) => {
    try {
      const { estado } = req.body as { estado?: unknown };
      if (typeof estado !== "boolean") return ErrorService.send(res, 400, "'estado' debe ser boolean", "BAD_REQUEST");
      return res.status(200).json({ proyecto: await this.proyectos.updateProyectoStatus(String(req.params.id), estado, projectAccessFromRequest(req)) });
    } catch (error) {
      return ErrorService.handleApiError(error, res);
    }
  };

  deleteProyecto = async (req: Request, res: Response) => {
    try {
      return res.status(200).json({ proyecto: await this.proyectos.deleteProyecto(String(req.params.id), projectAccessFromRequest(req)) });
    } catch (error) {
      return ErrorService.handleApiError(error, res);
    }
  };
}
