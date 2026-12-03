import { Router } from "express";
import { validate } from "../../middlewares/validate.middleware";
import { RegisterUserSchema } from "../../../domain/dtos/auth/register-user.dto";
import { LoginEmailSchema } from "../../../domain/dtos/auth/login-email.dto";
import { LoginPhoneSchema } from "../../../domain/dtos/auth/login-phone.dto";
import { ForgotPasswordSchema } from "../../../domain/dtos/auth/forgot-password.dto";
import { ResetPasswordSchema } from "../../../domain/dtos/auth/reset-password.dto";
import { ResendValidationEmailSchema } from "../../../domain/dtos/auth/resend-validation-email.dto";
import { buildAuthController } from "../../dependencies";
import { AuthMiddleware, rateLimitMiddleware } from "../../middlewares";

export class AuthRoutes {
  static get routes(): Router {
    const router = Router();

    const controller = buildAuthController();
    const strictAuthRateLimit = rateLimitMiddleware({
      windowMs: 15 * 60 * 1000,
      maxRequests: 8,
    });
    const emailRateLimit = rateLimitMiddleware({
      windowMs: 15 * 60 * 1000,
      maxRequests: 4,
    });

    router.post(
      "/register-user",
      strictAuthRateLimit,
      validate({ body: RegisterUserSchema }),
      controller.registerUser,
    );
    router.post("/login-correo", validate({ body: LoginEmailSchema }), controller.loginCorreo);
    router.post("/login-telefono", validate({ body: LoginPhoneSchema }), controller.loginTelefono);
    router.post(
      "/forgot-password",
      emailRateLimit,
      validate({ body: ForgotPasswordSchema }),
      controller.forgotPassword,
    );
    router.post(
      "/resend-validation-email",
      emailRateLimit,
      validate({ body: ResendValidationEmailSchema }),
      controller.resendValidationEmail,
    );
    router.get("/reset-password/:token", controller.renderResetPasswordPage);
    router.post(
      "/reset-password",
      strictAuthRateLimit,
      validate({ body: ResetPasswordSchema }),
      controller.resetPassword,
    );
    router.get("/validate-email/:token", controller.validateEmail);
    router.get("/renew", AuthMiddleware.requireAuth, controller.renewToken);

    return router;
  }
}
