import { Request, Response } from "express";
import type { CreateUserDto } from "../../../domain/dtos/auth/create-user.dto";
import type { UpdateUserDto } from "../../../domain/dtos/auth/update-user.dto";
import { UserService } from "../../../application/services/auth/user.service";
import { ErrorService } from "../../helpers/error.service";
import { listResponse } from "../../../application/services/shared/pagination-query";
import { deleteManagedUserImage } from "../../../config/plugins/user-image.plugin";

export class UserController {
  constructor(private readonly userService: UserService) {}

  createUser = async (req: Request, res: Response) => {
    try {
      const createUserDto = req.body as CreateUserDto;

      const usuario = await this.userService.createUser(createUserDto);

      return res.status(201).json({
        usuario,
      });
    } catch (error) {
      if (req.file?.filename) {
        deleteManagedUserImage(`/uploads/users/${req.file.filename}`);
      }

      return ErrorService.handleApiError(error, res);
    }
  };

  getUsers = async (req: Request, res: Response) => {
    try {
      const usuarios = await this.userService.getUsers();

      return res.status(200).json(listResponse(usuarios, req.query));
    } catch (error) {
      return ErrorService.handleApiError(error, res);
    }
  };

  getUserById = async (req: Request, res: Response) => {
    try {
      const usuario = await this.userService.getUserById(
        String(req.params.id),
      );

      return res.status(200).json({
        usuario,
      });
    } catch (error) {
      return ErrorService.handleApiError(error, res);
    }
  };

  updateUser = async (req: Request, res: Response) => {
    try {
      const id = String(req.params.id);

      const { expectedUpdatedAt, ...updateUserDto } = req.body as UpdateUserDto;

      const usuario = await this.userService.updateUser(
        id,
        updateUserDto,
        expectedUpdatedAt,
      );

      return res.status(200).json({
        usuario,
      });
    } catch (error) {
      if (req.file?.filename) {
        deleteManagedUserImage(`/uploads/users/${req.file.filename}`);
      }

      return ErrorService.handleApiError(error, res);
    }
  };

  updateUserStatus = async (req: Request, res: Response) => {
    try {
      const id = String(req.params.id);
      const { estado } = req.body as {
        estado?: unknown;
      };

      if (typeof estado !== "boolean") {
        return ErrorService.send(res, 400, "'estado' debe ser boolean", "BAD_REQUEST");
      }

      const usuario = await this.userService.updateUserStatus(id, estado);

      return res.status(200).json({
        usuario,
      });
    } catch (error) {
      return ErrorService.handleApiError(error, res);
    }
  };

  deleteUser = async (req: Request, res: Response) => {
    try {
      const usuario = await this.userService.deleteUser(
        String(req.params.id),
      );

      return res.status(200).json({
        usuario,
      });
    } catch (error) {
      return ErrorService.handleApiError(error, res);
    }
  };
}
