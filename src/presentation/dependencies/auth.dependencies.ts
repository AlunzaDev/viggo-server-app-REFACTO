import { envs } from "../../config";
import { AuthController } from "../routes/auth/auth.controller";
import { PermissionProfileController } from "../routes/auth/permission-profile.controller";
import { UserController } from "../routes/auth/user.controller";
import { AuthService } from "../../application/services/auth/auth.service";
import { PermissionProfileService } from "../../application/services/auth/permission-profile.service";
import { UserService } from "../../application/services/auth/user.service";
import { mailer } from "../../infrastructure/mailer";
import { MailerAccountMailer } from "../../infrastructure/mailer/account-mailer";
import { BcryptPasswordHasher } from "../../infrastructure/auth/bcrypt-password-hasher";
import { JwtTokenSigner } from "../../infrastructure/auth/jwt-token-signer";
import {
  buildAuthRepository,
  buildPermissionProfileRepository,
  buildUserRepository,
} from "./repositories.dependencies";

const buildAuthService = () =>
  new AuthService(
    buildAuthRepository(),
    new MailerAccountMailer(mailer),
    envs.WEB_SERVICE_URL,
    buildPermissionProfileRepository(),
    new BcryptPasswordHasher(),
    new JwtTokenSigner(),
  );

export const buildAuthController = (): AuthController =>
  new AuthController(buildAuthService());

export const buildUserController = (): UserController =>
  new UserController(
    new UserService(
      buildUserRepository(),
      buildPermissionProfileRepository(),
      buildAuthService(),
      new BcryptPasswordHasher(),
    ),
  );

export const buildPermissionProfileController = (): PermissionProfileController =>
  new PermissionProfileController(
    new PermissionProfileService(buildPermissionProfileRepository(), buildUserRepository()),
  );
