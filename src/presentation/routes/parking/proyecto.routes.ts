import { Router } from "express";
import { validate } from "../../middlewares/validate.middleware";
import { normalizeProjectBody } from "../../middlewares/project-body.middleware";
import { CreateProjectSchema } from "../../../domain/dtos/parking/create-project.dto";
import { UpdateProjectSchema } from "../../../domain/dtos/parking/update-project.dto";
import { ProjectListQuerySchema } from "../../../domain/dtos/parking/project-list-query.dto";
import { buildProyectoController } from "../../dependencies";
import { AuthMiddleware } from "../../middlewares";
import { AUTH_ROLES } from "../../../domain/constants";
import { uploadProjectImage } from "../../middlewares/project-image-upload.middleware";

export class ProyectoRoutes {
  static get routes(): Router {
    const router = Router();

    const controller = buildProyectoController();
    const adminRoles = AuthMiddleware.requireRoles(
      AUTH_ROLES.ADMIN,
      AUTH_ROLES.SUPER,
    );
    const projectModuleAccess = AuthMiddleware.requireModules("projects");

    router.post(
      "/",
      AuthMiddleware.requireAuth,
      adminRoles,
      projectModuleAccess,
      uploadProjectImage,
      normalizeProjectBody(),
      validate({ body: CreateProjectSchema }),
      controller.createProyecto,
    );
    router.get("/", AuthMiddleware.requireAuth, projectModuleAccess, validate({ query: ProjectListQuerySchema }), controller.getProyectos);
    router.get("/:id", AuthMiddleware.requireAuth, projectModuleAccess, controller.getProyectoById);
    router.get("/:id/tarifa", AuthMiddleware.requireAuth, projectModuleAccess, controller.getParkingRate);
    router.get(
      "/:id/installation-link-token",
      AuthMiddleware.requireAuth,
      adminRoles,
      projectModuleAccess,
      controller.getInstallationLinkToken,
    );
    router.post(
      "/:id/installation-link-token",
      AuthMiddleware.requireAuth,
      adminRoles,
      projectModuleAccess,
      controller.regenerateInstallationLinkToken,
    );
    router.patch(
      "/:id/status",
      AuthMiddleware.requireAuth,
      adminRoles,
      projectModuleAccess,
      controller.updateProyectoStatus,
    );
    router.patch(
      "/:id",
      AuthMiddleware.requireAuth,
      adminRoles,
      projectModuleAccess,
      uploadProjectImage,
      normalizeProjectBody(true),
      validate({ body: UpdateProjectSchema }),
      controller.updateProyecto,
    );
    router.delete(
      "/:id",
      AuthMiddleware.requireAuth,
      AuthMiddleware.requireRoles(AUTH_ROLES.SUPER),
      projectModuleAccess,
      controller.deleteProyecto,
    );

    return router;
  }
}
