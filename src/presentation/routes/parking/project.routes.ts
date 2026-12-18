import { Router } from "express";
import { validate } from "../../middlewares/validate.middleware";
import { normalizeProjectBody } from "../../middlewares/project-body.middleware";
import { CreateProjectSchema } from "../../../domain/dtos/parking/create-project.dto";
import { UpdateProjectSchema } from "../../../domain/dtos/parking/update-project.dto";
import { ProjectListQuerySchema } from "../../../domain/dtos/parking/project-list-query.dto";
import { buildProjectController } from "../../dependencies";
import { AuthMiddleware } from "../../middlewares";
import { AUTH_ROLES } from "../../../domain/constants";
import { uploadProjectImage } from "../../middlewares/project-image-upload.middleware";

export class ProjectRoutes {
  static get routes(): Router {
    const router = Router();

    const controller = buildProjectController();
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
      validate({ body: CreateProjectSchema, unknownBody: "ignore" }),
      controller.createProject,
    );
    router.get("/", AuthMiddleware.requireAuth, projectModuleAccess, validate({ query: ProjectListQuerySchema }), controller.getProjects);
    router.get("/:id", AuthMiddleware.requireAuth, projectModuleAccess, controller.getProjectById);
    router.get("/:id/tarifa", AuthMiddleware.requireAuth, projectModuleAccess, controller.getParkingRate);
    router.get(
      "/:id/installation-link-token",
      AuthMiddleware.requireAuth,
      adminRoles,
      projectModuleAccess,
      AuthMiddleware.requireModuleLevel("full", "projects"),
      controller.getInstallationLinkToken,
    );
    router.post(
      "/:id/installation-link-token",
      AuthMiddleware.requireAuth,
      adminRoles,
      projectModuleAccess,
      AuthMiddleware.requireModuleLevel("full", "projects"),
      controller.regenerateInstallationLinkToken,
    );
    router.patch(
      "/:id/status",
      AuthMiddleware.requireAuth,
      adminRoles,
      projectModuleAccess,
      AuthMiddleware.requireModuleLevel("full", "projects"),
      controller.updateProjectStatus,
    );
    router.patch(
      "/:id",
      AuthMiddleware.requireAuth,
      adminRoles,
      projectModuleAccess,
      uploadProjectImage,
      normalizeProjectBody(true),
      validate({ body: UpdateProjectSchema, unknownBody: "ignore" }),
      controller.updateProject,
    );
    router.delete(
      "/:id",
      AuthMiddleware.requireAuth,
      AuthMiddleware.requireRoles(AUTH_ROLES.SUPER),
      projectModuleAccess,
      controller.deleteProject,
    );

    return router;
  }
}
