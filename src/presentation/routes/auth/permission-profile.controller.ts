import { type Request, type Response } from "express";

import { isUserAppAccess } from "../../../domain/constants";
import type { CreatePermissionProfileDto } from "../../../domain/dtos/auth/create-permission-profile.dto";
import type { UpdatePermissionProfileDto } from "../../../domain/dtos/auth/update-permission-profile.dto";
import { PermissionProfileService } from "../../../application/services/auth/permission-profile.service";
import { ErrorService } from "../../helpers/error.service";
import { listResponse } from "../../../application/services/shared/pagination-query";
import { CustomError } from "../../../domain/errors/custom.error";
import { getAuthenticatedRequestUser } from "../../middlewares/auth.middleware";

export class PermissionProfileController {
  constructor(private readonly service: PermissionProfileService) {}

  createProfile = async (req: Request, res: Response) => {
    try {
      const dto = req.body as CreatePermissionProfileDto;

      const profile = await this.service.createProfile(dto);

      return res.status(201).json({
        profile,
      });
    } catch (error) {
      return ErrorService.handleApiError(error, res);
    }
  };

  getProfiles = async (req: Request, res: Response) => {
    try {
      const app = req.query.app;

      if (app !== undefined && !isUserAppAccess(app)) {
        throw CustomError.badRequest("'app' no es una aplicación válida");
      }

      const profiles = await this.service.getProfiles(app);

      return res.status(200).json(listResponse(profiles));
    } catch (error) {
      return ErrorService.handleApiError(error, res);
    }
  };

  getProfileById = async (req: Request, res: Response) => {
    try {
      const profile = await this.service.getProfileById(String(req.params.id));

      return res.status(200).json({
        profile,
      });
    } catch (error) {
      return ErrorService.handleApiError(error, res);
    }
  };

  updateProfile = async (req: Request, res: Response) => {
    try {
      const { expectedUpdatedAt, ...dto } = req.body as UpdatePermissionProfileDto;

      const profile = await this.service.updateProfile(
        String(req.params.id),
        dto,
        getAuthenticatedRequestUser(req)?.id,
        expectedUpdatedAt,
      );

      return res.status(200).json({
        profile,
      });
    } catch (error) {
      return ErrorService.handleApiError(error, res);
    }
  };

  deleteProfile = async (req: Request, res: Response) => {
    try {
      const profile = await this.service.deleteProfile(String(req.params.id));

      return res.status(200).json({
        profile,
      });
    } catch (error) {
      return ErrorService.handleApiError(error, res);
    }
  };
}
