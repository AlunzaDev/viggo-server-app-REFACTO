import { Request, Response } from "express";
import type { CreateProjectDto } from "../../../domain/dtos/parking/create-project.dto";
import type { ProjectListQueryDto } from "../../../domain/dtos/parking/project-list-query.dto";
import type { UpdateProjectDto } from "../../../domain/dtos/parking/update-project.dto";
import { ErrorService } from "../../helpers/error.service";
import { deleteManagedProjectImage } from "../../../config/plugins/project-image.plugin";
import { projectAccessFromRequest } from "../../middlewares";
import type { ProjectService } from "../../../application/services/parking/project.service";
import { toMobileParkingArea } from "../../../application/services/parking/mobile-parking-area.presenter";
import {
  buildPaginatedResponse,
  paginateArray,
  parsePaginationDateQuery,
} from "../../../application/services/shared/pagination-query";

/** HTTP for the parkings; the rules and the user's scope live in ProjectService. */
export class ProjectController {
  constructor(private readonly proyectos: ProjectService) {}

  getParkingRate = async (req: Request, res: Response) => {
    try {
      return res.status(200).json(await this.proyectos.getParkingRate(String(req.params.id), projectAccessFromRequest(req)));
    } catch (error) {
      return ErrorService.handleApiError(error, res);
    }
  };

  createProject = async (req: Request, res: Response) => {
    try {
      const dto = req.body as CreateProjectDto;
      return res.status(201).json(await this.proyectos.createProject(dto));
    } catch (error) {
      // The uploaded image is not kept when the parking was not created.
      if (req.file?.filename) deleteManagedProjectImage(`/uploads/projects/${req.file.filename}`);
      return ErrorService.handleApiError(error, res);
    }
  };

  /** Without `page`/`limit` the whole list; with them, a page. */
  getProjects = async (req: Request, res: Response) => {
    try {
      const query = req.query as unknown as ProjectListQueryDto;
      const { page, limit } = parsePaginationDateQuery(query);
      const proyectos = await this.proyectos.listProjects({ estado: query.estado, ciudad: query.ciudad, search: query.search }, projectAccessFromRequest(req));
      if (query.page === undefined && query.limit === undefined) return res.status(200).json({ proyectos });
      return res.status(200).json(buildPaginatedResponse("proyectos", paginateArray(proyectos, page, limit), proyectos.length, page, limit));
    } catch (error) {
      return ErrorService.handleApiError(error, res);
    }
  };

  /** Catálogo mínimo para geodetección; no expone red, instalación ni soporte remoto. */
  getMobileParkingAreas = async (_req: Request, res: Response) => {
    try {
      const proyectos = (await this.proyectos.getProjects()).filter((proyecto) => proyecto.estado).map(toMobileParkingArea);
      return res.status(200).json({ proyectos, total: proyectos.length });
    } catch (error) {
      return ErrorService.handleApiError(error, res);
    }
  };

  getProjectById = async (req: Request, res: Response) => {
    try {
      return res.status(200).json({ proyecto: await this.proyectos.getProjectById(String(req.params.id), projectAccessFromRequest(req)) });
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

  updateProject = async (req: Request, res: Response) => {
    try {
      const dto = req.body as UpdateProjectDto;
      return res.status(200).json({ proyecto: await this.proyectos.updateProject(String(req.params.id), dto, projectAccessFromRequest(req)) });
    } catch (error) {
      if (req.file?.filename) deleteManagedProjectImage(`/uploads/projects/${req.file.filename}`);
      return ErrorService.handleApiError(error, res);
    }
  };

  updateProjectStatus = async (req: Request, res: Response) => {
    try {
      const { estado } = req.body as { estado?: unknown };
      if (typeof estado !== "boolean") return ErrorService.send(res, 400, "'estado' debe ser boolean", "BAD_REQUEST");
      return res.status(200).json({ proyecto: await this.proyectos.updateProjectStatus(String(req.params.id), estado, projectAccessFromRequest(req)) });
    } catch (error) {
      return ErrorService.handleApiError(error, res);
    }
  };

  deleteProject = async (req: Request, res: Response) => {
    try {
      return res.status(200).json({ proyecto: await this.proyectos.deleteProject(String(req.params.id), projectAccessFromRequest(req)) });
    } catch (error) {
      return ErrorService.handleApiError(error, res);
    }
  };
}
