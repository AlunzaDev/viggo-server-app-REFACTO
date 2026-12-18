import { Router } from "express";
import { validate } from "../../middlewares/validate.middleware";
import { CreateUserSchema } from "../../../domain/dtos/auth/create-user.dto";
import { UpdateUserSchema } from "../../../domain/dtos/auth/update-user.dto";
import { normalizeUserBody } from "../../middlewares/user-body.middleware";
import { AUTH_ROLES } from "../../../domain/constants";
import { buildUserController } from "../../dependencies";
import { AuthMiddleware } from "../../middlewares";
import { uploadUserImage } from "../../middlewares/user-image-upload.middleware";

export class UserRoutes {
  static get routes(): Router {
    const router = Router();

    const controller = buildUserController();
    const adminRoles = AuthMiddleware.requireRoles(
      AUTH_ROLES.ADMIN,
      AUTH_ROLES.SUPER,
    );
    const userModuleAccess = AuthMiddleware.requireModules("users");

    router.use(AuthMiddleware.requireAuth, adminRoles, userModuleAccess);

    router.post(
      "/",
      AuthMiddleware.protectSuperUser,
      uploadUserImage,
      normalizeUserBody(),
      validate({ body: CreateUserSchema, unknownBody: "ignore" }),
      controller.createUser,
    );
    router.get("/", controller.getUsers);
    router.get("/:id", controller.getUserById);
    router.patch("/:id/status", AuthMiddleware.protectSuperUser, AuthMiddleware.requireModuleLevel("full", "users"), controller.updateUserStatus);
    router.patch(
      "/:id",
      AuthMiddleware.protectSuperUser,
      uploadUserImage,
      normalizeUserBody(true),
      validate({ body: UpdateUserSchema, unknownBody: "ignore" }),
      controller.updateUser,
    );
    router.delete("/:id", AuthMiddleware.requireRoles(AUTH_ROLES.SUPER), controller.deleteUser);

    return router;
  }
}
