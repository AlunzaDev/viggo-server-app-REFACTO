import { envs } from "../../config";
import { AuthController } from "../routes/auth/auth.controller";
import { PermissionProfileController } from "../routes/auth/permission-profile.controller";
import { UsuarioController } from "../routes/auth/usuario.controller";
import { AuthService } from "../../application/services/auth/auth.service";
import { PermissionProfileService } from "../../application/services/auth/permission-profile.service";
import { UsuarioService } from "../../application/services/auth/usuario.service";
import { EmailService } from "../../infrastructure/email/email.service";
import { BcryptPasswordHasher } from "../../infrastructure/auth/bcrypt-password-hasher";
import { JwtTokenSigner } from "../../infrastructure/auth/jwt-token-signer";
import {
  buildAuthRepository,
  buildPermissionProfileRepository,
  buildUsuarioRepository,
} from "./repositories.dependencies";

const buildAuthService = () =>
  new AuthService(
    buildAuthRepository(),
    new EmailService(),
    envs.WEB_SERVICE_URL,
    buildPermissionProfileRepository(),
    new BcryptPasswordHasher(),
    new JwtTokenSigner(),
  );

export const buildAuthController = (): AuthController =>
  new AuthController(buildAuthService());

export const buildUsuarioController = (): UsuarioController =>
  new UsuarioController(
    new UsuarioService(
      buildUsuarioRepository(),
      buildPermissionProfileRepository(),
      buildAuthService(),
      new BcryptPasswordHasher(),
    ),
  );

export const buildPermissionProfileController = (): PermissionProfileController =>
  new PermissionProfileController(
    new PermissionProfileService(buildPermissionProfileRepository(), buildUsuarioRepository()),
  );
