import { Router } from "express";
import { AUTH_ROLES } from "../../../domain/constants";
import { buildInstallationsController } from "../../dependencies";
import { AuthMiddleware } from "../../middlewares";

export class InstallationsRoutes {
  static get routes(): Router {
    const router = Router();
    const controller = buildInstallationsController();
    const adminRoles = AuthMiddleware.requireRoles(AUTH_ROLES.ADMIN, AUTH_ROLES.SUPER);
    const installationsModuleAccess = AuthMiddleware.requireModules("installations");

    router.use(AuthMiddleware.requireAuth, adminRoles, installationsModuleAccess);
    router.get("/", controller.getRequests);
    router.get("/:installationId/connectivity", controller.getConnectivity);
    router.patch("/:id/approve", AuthMiddleware.requireModuleLevel("full", "installations"), controller.approveRequest);
    router.patch("/:id/reject", AuthMiddleware.requireModuleLevel("full", "installations"), controller.rejectRequest);
    router.patch("/:id/unlink-temporary", AuthMiddleware.requireModuleLevel("full", "installations"), controller.unlinkTemporary);
    router.post("/:id/rotate-token", AuthMiddleware.requireModuleLevel("full", "installations"), controller.requestTokenRotation);
    router.patch("/:id/unlink-permanent", AuthMiddleware.requireRoles(AUTH_ROLES.SUPER), AuthMiddleware.requireModuleLevel("full", "installations"), controller.unlinkPermanent);

    return router;
  }
}
