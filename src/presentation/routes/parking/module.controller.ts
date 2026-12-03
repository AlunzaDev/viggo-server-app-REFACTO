import type { Request, Response } from "express";
import type { CreateModuleDto } from "../../../domain/dtos/parking/create-module.dto";
import type { ModuleListQueryDto } from "../../../domain/dtos/parking/module-list-query.dto";
import type { ModuleSubmoduleDto } from "../../../domain/dtos/parking/module-submodule.dto";
import type { UpdateModuleDto } from "../../../domain/dtos/parking/update-module.dto";
import type { ModuleEntity, ModuleSubmodule } from "../../../domain/entities/parking/module.entity";
import { projectAccessFromRequest } from "../../middlewares";
import { ErrorService } from "../../helpers/error.service";
import { CustomError } from "../../../domain/errors/custom.error";
import type { ModuleCrudService } from "../../../application/services/parking/module-crud.service";
import { buildPaginatedResponse, paginateArray, parsePaginationDateQuery } from "../../../application/services/shared/pagination-query";

const serializeModule = (modulo: ModuleEntity) => ({
  id: modulo.id,
  nombre: modulo.nombre,
  proyecto: modulo.proyecto,
  tipo: modulo.tipo,
  capabilities: modulo.capabilities,
  estado: modulo.estado,
  identificador: modulo.identificador,
  ip: modulo.ip,
  mac: modulo.mac,
  ubicacion: modulo.ubicacion,
  coordinates: modulo.coordinates,
  descripcion: modulo.descripcion,
  deviceBinding: modulo.deviceBinding,
  deviceBindingRequests: modulo.deviceBindingRequests,
  deviceRuntimeSnapshot: modulo.deviceRuntimeSnapshot,
  remoteSupport: modulo.remoteSupport,
  submodulos: modulo.submodulos,
});

const serializeSubmodule = (submodulo: ModuleSubmodule) => ({
  submoduloId: submodulo.submoduloId,
  nombre: submodulo.nombre,
  tipo: submodulo.tipo,
  identificador: submodulo.identificador,
  ip: submodulo.ip,
  mac: submodulo.mac,
  ubicacion: submodulo.ubicacion,
  coordinates: submodulo.coordinates,
  descripcion: submodulo.descripcion,
  estado: submodulo.estado,
});

/** HTTP for the device catalog; the rules and the user's scope live in ModuleCrudService. */
export class ModuleController {
  constructor(private readonly modulos: ModuleCrudService) {}

  createModule = async (req: Request, res: Response) => {
    try {
      const dto = req.body as CreateModuleDto;
      const modulo = await this.modulos.createModule(dto, projectAccessFromRequest(req));
      return res.status(201).json({ modulo: serializeModule(modulo) });
    } catch (error) {
      return ErrorService.handleApiError(error, res);
    }
  };

  /** Without `page`/`limit` the whole list; with them, a page. */
  getModules = async (req: Request, res: Response) => {
    try {
      const query = req.query as unknown as ModuleListQueryDto;
      const { page, limit } = parsePaginationDateQuery(query);
      const modulos = (await this.modulos.listModules({ proyecto: query.proyecto, tipos: query.tipos, estado: query.estado, search: query.search }, projectAccessFromRequest(req))).map(serializeModule);
      if (query.page === undefined && query.limit === undefined) return res.status(200).json({ modulos });
      return res.status(200).json(buildPaginatedResponse("modulos", paginateArray(modulos, page, limit), modulos.length, page, limit));
    } catch (error) {
      return ErrorService.handleApiError(error, res);
    }
  };

  getModulesByProject = async (req: Request, res: Response) => {
    try {
      const modulos = await this.modulos.getModulesByProject(String(req.params.proyectoId), projectAccessFromRequest(req));
      return res.status(200).json({ modulos: modulos.map(serializeModule) });
    } catch (error) {
      return ErrorService.handleApiError(error, res);
    }
  };

  getModuleByIdentificador = async (req: Request, res: Response) => {
    try {
      const modulo = await this.modulos.getModuleByIdentificador(String(req.params.identificador), projectAccessFromRequest(req));
      return res.status(200).json({ modulo: serializeModule(modulo) });
    } catch (error) {
      return ErrorService.handleApiError(error, res);
    }
  };

  getModuleById = async (req: Request, res: Response) => {
    try {
      const modulo = await this.modulos.getModuleById(String(req.params.id), projectAccessFromRequest(req));
      return res.status(200).json({ modulo: serializeModule(modulo) });
    } catch (error) {
      return ErrorService.handleApiError(error, res);
    }
  };

  updateModule = async (req: Request, res: Response) => {
    try {
      const dto = req.body as UpdateModuleDto;
      const modulo = await this.modulos.updateModule(String(req.params.id), dto, projectAccessFromRequest(req));
      return res.status(200).json({ modulo: serializeModule(modulo) });
    } catch (error) {
      return ErrorService.handleApiError(error, res);
    }
  };

  updateModuleStatus = async (req: Request, res: Response) => {
    try {
      const { estado } = req.body as { estado?: unknown };
      if (typeof estado !== "boolean") throw CustomError.badRequest("'estado' debe ser boolean");
      const modulo = await this.modulos.updateModuleStatus(String(req.params.id), estado, projectAccessFromRequest(req));
      return res.status(200).json({ modulo: serializeModule(modulo) });
    } catch (error) {
      return ErrorService.handleApiError(error, res);
    }
  };

  getSubmodules = async (req: Request, res: Response) => {
    try {
      const submodulos = await this.modulos.getSubmodules(String(req.params.id), projectAccessFromRequest(req));
      return res.status(200).json({ submodulos: submodulos.map(serializeSubmodule) });
    } catch (error) {
      return ErrorService.handleApiError(error, res);
    }
  };

  createSubmodule = async (req: Request, res: Response) => {
    try {
      const dto = req.body as ModuleSubmoduleDto;
      const submodulo = await this.modulos.addSubmodule(String(req.params.id), dto, projectAccessFromRequest(req));
      return res.status(201).json({ submodulo: serializeSubmodule(submodulo) });
    } catch (error) {
      return ErrorService.handleApiError(error, res);
    }
  };

  updateSubmodule = async (req: Request, res: Response) => {
    try {
      const dto = req.body as ModuleSubmoduleDto;
      const submodulo = await this.modulos.updateSubmodule(String(req.params.id), String(req.params.submoduloId), dto, projectAccessFromRequest(req));
      return res.status(200).json({ submodulo: serializeSubmodule(submodulo) });
    } catch (error) {
      return ErrorService.handleApiError(error, res);
    }
  };

  deleteSubmodule = async (req: Request, res: Response) => {
    try {
      const modulo = await this.modulos.deleteSubmodule(String(req.params.id), String(req.params.submoduloId), projectAccessFromRequest(req));
      return res.status(200).json({ modulo: serializeModule(modulo) });
    } catch (error) {
      return ErrorService.handleApiError(error, res);
    }
  };

  deleteModule = async (req: Request, res: Response) => {
    try {
      const modulo = await this.modulos.deleteModule(String(req.params.id), projectAccessFromRequest(req));
      return res.status(200).json({ modulo: serializeModule(modulo) });
    } catch (error) {
      return ErrorService.handleApiError(error, res);
    }
  };
}
