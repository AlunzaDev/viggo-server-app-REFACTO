import { CreatePensionSchema } from "../../../domain/dtos/pension/create-pension.dto";
import { UpdatePensionSchema } from "../../../domain/dtos/pension/update-pension.dto";
import { validate } from "../../middlewares/validate.middleware";
import { Router } from "express";
import { buildPensionController } from "../../dependencies";
import { AuthMiddleware } from "../../middlewares";
import { AUTH_ROLES } from "../../../domain/constants";

export class PensionRoutes {
  static get routes(): Router {
    const router = Router();

    const controller = buildPensionController();
    const adminRoles = AuthMiddleware.requireRoles(
      AUTH_ROLES.ADMIN,
      AUTH_ROLES.SUPER,
    );
    const pensionModuleAccess = AuthMiddleware.requireModules("pensions");

    router.post(
      "/",
      AuthMiddleware.requireAuth,
      adminRoles,
      pensionModuleAccess,
      validate({ body: CreatePensionSchema }), controller.createPension,
    );
    router.get("/", AuthMiddleware.requireAuth, pensionModuleAccess, controller.getPensiones);
    router.get(
      "/proyecto/:proyectoId",
      AuthMiddleware.requireAuth,
      pensionModuleAccess,
      controller.getPensionsByProject,
    );
    router.get("/:id", AuthMiddleware.requireAuth, pensionModuleAccess, controller.getPensionById);
    router.patch(
      "/:id/status",
      AuthMiddleware.requireAuth,
      adminRoles,
      pensionModuleAccess,
      AuthMiddleware.requireModuleLevel("full", "pensions"),
      controller.updatePensionStatus,
    );
    router.patch(
      "/:id",
      AuthMiddleware.requireAuth,
      adminRoles,
      pensionModuleAccess,
      validate({ body: UpdatePensionSchema }), controller.updatePension,
    );
    router.patch(
      "/:id/cancel",
      AuthMiddleware.requireAuth,
      AuthMiddleware.requireRoles(AUTH_ROLES.SUPER),
      pensionModuleAccess,
      AuthMiddleware.requireModuleLevel("full", "pensions"),
      controller.deletePension,
    );

    return router;
  }
}
