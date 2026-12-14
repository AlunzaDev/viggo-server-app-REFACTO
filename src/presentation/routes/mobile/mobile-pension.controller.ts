import type { Request, Response } from "express";
import type { PensionService } from "../../../application/services/pension/pension.service";
import { listResponse } from "../../../application/services/shared/pagination-query";
import { ErrorService } from "../../helpers/error.service";

/** Pensions a client of the app can contract: any active project, no assigned projects needed. */
export class MobilePensionController {
  constructor(private readonly pensionService: PensionService) {}

  getPensionsByProject = async (req: Request, res: Response) => {
    try {
      const pensiones = await this.pensionService.getOfferedPensionsByProject(String(req.params.proyectoId));
      return res.status(200).json(listResponse(pensiones, req.query));
    } catch (error) {
      return ErrorService.handleApiError(error, res);
    }
  };

  getPensionById = async (req: Request, res: Response) => {
    try {
      return res.status(200).json({ pension: await this.pensionService.getOfferedPensionById(String(req.params.id)) });
    } catch (error) {
      return ErrorService.handleApiError(error, res);
    }
  };
}
