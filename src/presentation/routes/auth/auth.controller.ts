import { Request, Response } from "express";

import { emailValidationSuccessHtml } from "../../../config";
import type { UserAppAccess } from "../../../domain/constants";

import type {
  ForgotPasswordDto,
  ResendValidationEmailDto,
  ResetPasswordDto,
} from "../../../domain/dtos";

import type { LoginEmailDto } from "../../../domain/dtos/auth/login-email.dto";
import type { LoginPhoneDto } from "../../../domain/dtos/auth/login-phone.dto";
import type { RegisterUserDto } from "../../../domain/dtos/auth/register-user.dto";

import { AuthService } from "../../../application/services/auth/auth.service";
import { ErrorService } from "../../helpers/error.service";
import { CustomError } from "../../../domain/errors/custom.error";

type AuthenticatedRequest = Request & {
  uid?: string;
  authApp?: UserAppAccess;
};

export class AuthController {
  constructor(private readonly authService: AuthService) {}

  registerUser = async (req: Request, res: Response) => {
    try {
      const registerUserDto = req.body as RegisterUserDto;

      const result = await this.authService.registerUser(registerUserDto);

      return res.status(201).json(result);
    } catch (error) {
      return ErrorService.handleApiError(error, res);
    }
  };

  loginCorreo = async (req: Request, res: Response) => {
    try {
      const loginEmailDto = req.body as LoginEmailDto;

      const result = await this.authService.loginCorreo(
        loginEmailDto.correo,
        loginEmailDto.password,
        loginEmailDto.app,
      );

      return res.status(200).json(result);
    } catch (error) {
      return ErrorService.handleApiError(error, res);
    }
  };

  loginTelefono = async (req: Request, res: Response) => {
    try {
      const loginPhoneDto = req.body as LoginPhoneDto;

      const result = await this.authService.loginTelefono(
        loginPhoneDto.telefono,
        loginPhoneDto.password,
        loginPhoneDto.app,
      );

      return res.status(200).json(result);
    } catch (error) {
      return ErrorService.handleApiError(error, res);
    }
  };

  forgotPassword = async (req: Request, res: Response) => {
    try {
      const forgotPasswordDto = req.body as ForgotPasswordDto;

      const result = await this.authService.forgotPassword(forgotPasswordDto);

      return res.status(200).json(result);
    } catch (error) {
      return ErrorService.handleApiError(error, res);
    }
  };

  resetPassword = async (req: Request, res: Response) => {
    try {
      const resetPasswordDto = req.body as ResetPasswordDto;

      const result = await this.authService.resetPassword(resetPasswordDto);

      return res.status(200).json(result);
    } catch (error) {
      return ErrorService.handleApiError(error, res);
    }
  };

  renderResetPasswordPage = async (req: Request, res: Response) => {
    try {
      const token = String(req.params.token ?? "").trim();

      const result = await this.authService.getResetPasswordPage(token);

      return res.status(result.statusCode).send(result.html);
    } catch (error) {
      return ErrorService.handleApiError(error, res);
    }
  };

  renewToken = async (req: Request, res: Response) => {
    try {
      const authRequest = req as AuthenticatedRequest;

      const userId = String(authRequest.uid ?? "").trim();
      const app = authRequest.authApp;

      if (!userId || !app) {
        throw CustomError.unauthorized("Sesión inválida");
      }

      const result = await this.authService.renewToken(userId, app);

      return res.status(200).json(result);
    } catch (error) {
      return ErrorService.handleApiError(error, res);
    }
  };

  validateEmail = async (req: Request, res: Response) => {
    try {
      const token = String(req.params.token ?? "").trim();

      await this.authService.validateEmail(token);

      return res
        .status(200)
        .type("html")
        .send(emailValidationSuccessHtml());
    } catch (error) {
      return ErrorService.handleApiError(error, res);
    }
  };

  resendValidationEmail = async (req: Request, res: Response) => {
    try {
      const resendValidationEmailDto = req.body as ResendValidationEmailDto;

      const result = await this.authService.resendValidationEmail(
        resendValidationEmailDto,
      );

      return res.status(200).json(result);
    } catch (error) {
      return ErrorService.handleApiError(error, res);
    }
  };
}