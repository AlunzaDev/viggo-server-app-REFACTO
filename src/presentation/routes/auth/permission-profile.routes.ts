import { Router } from "express";
import { validate } from "../../middlewares/validate.middleware";
import { CreatePermissionProfileSchema } from "../../../domain/dtos/auth/create-permission-profile.dto";
import { UpdatePermissionProfileSchema } from "../../../domain/dtos/auth/update-permission-profile.dto";
import { AUTH_ROLES } from "../../../domain/constants";
import { buildPermissionProfileController } from "../../dependencies";
import { AuthMiddleware } from "../../middlewares";

export class PermissionProfileRoutes {
  static get routes(): Router {
    const router = Router();
    const controller = buildPermissionProfileController();
    const adminRoles = AuthMiddleware.requireRoles(
      AUTH_ROLES.ADMIN,
      AUTH_ROLES.SUPER,
    );
    const permissionModuleAccess = AuthMiddleware.requireModules(
      "permissionProfiles",
    );

    router.use(AuthMiddleware.requireAuth, adminRoles, permissionModuleAccess);

    router.post("/", validate({ body: CreatePermissionProfileSchema }), controller.createProfile);
    router.get("/", controller.getProfiles);
    router.get("/:id", controller.getProfileById);
    router.patch("/:id", validate({ body: UpdatePermissionProfileSchema }), controller.updateProfile);
    router.delete("/:id", AuthMiddleware.requireRoles(AUTH_ROLES.SUPER), controller.deleteProfile);

    return router;
  }
}
