import { Request, Response } from "express";
import type { CreateUserDto } from "../../../domain/dtos/auth/create-user.dto";
import type { UpdateUserDto } from "../../../domain/dtos/auth/update-user.dto";
import { UsuarioService } from "../../../application/services/auth/usuario.service";
import { ErrorService } from "../../helpers/error.service";
import { deleteManagedUserImage } from "../../../config/plugins/user-image.plugin";

export class UsuarioController {
  constructor(private readonly usuarioService: UsuarioService) {}

  createUsuario = async (req: Request, res: Response) => {
    try {
      const createUserDto = req.body as CreateUserDto;

      const usuario = await this.usuarioService.createUsuario(createUserDto);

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

  getUsuarios = async (_req: Request, res: Response) => {
    try {
      const usuarios = await this.usuarioService.getUsuarios();

      return res.status(200).json({
        usuarios,
      });
    } catch (error) {
      return ErrorService.handleApiError(error, res);
    }
  };

  getUsuarioById = async (req: Request, res: Response) => {
    try {
      const usuario = await this.usuarioService.getUsuarioById(
        String(req.params.id),
      );

      return res.status(200).json({
        usuario,
      });
    } catch (error) {
      return ErrorService.handleApiError(error, res);
    }
  };

  updateUsuario = async (req: Request, res: Response) => {
    try {
      const id = String(req.params.id);

      const updateUserDto = req.body as UpdateUserDto;

      const usuario = await this.usuarioService.updateUsuario(
        id,
        updateUserDto,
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

  updateUsuarioStatus = async (req: Request, res: Response) => {
    try {
      const id = String(req.params.id);
      const { estado } = req.body as {
        estado?: unknown;
      };

      if (typeof estado !== "boolean") {
        return ErrorService.send(res, 400, "'estado' debe ser boolean", "BAD_REQUEST");
      }

      const usuario = await this.usuarioService.updateUsuarioStatus(id, estado);

      return res.status(200).json({
        usuario,
      });
    } catch (error) {
      return ErrorService.handleApiError(error, res);
    }
  };

  deleteUsuario = async (req: Request, res: Response) => {
    try {
      const usuario = await this.usuarioService.deleteUsuario(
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
