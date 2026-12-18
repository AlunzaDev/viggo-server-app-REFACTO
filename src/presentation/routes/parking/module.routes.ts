import { Router } from "express";
import { validate } from "../../middlewares/validate.middleware";
import { CreateModuleSchema } from "../../../domain/dtos/parking/create-module.dto";
import { UpdateModuleSchema } from "../../../domain/dtos/parking/update-module.dto";
import { ModuleSubmoduleSchema, UpdateModuleSubmoduleSchema } from "../../../domain/dtos/parking/module-submodule.dto";
import { ModuleListQuerySchema } from "../../../domain/dtos/parking/module-list-query.dto";
import { AUTH_ROLES } from "../../../domain/constants";
import { buildModuleController } from "../../dependencies";
import { AuthMiddleware } from "../../middlewares";

export class ModuleRoutes {
  static get routes(): Router {
    const router = Router();
    const controller = buildModuleController();
    const adminRoles = AuthMiddleware.requireRoles(AUTH_ROLES.ADMIN, AUTH_ROLES.SUPER);
    const moduleAccess = AuthMiddleware.requireModules("modules");

    router.get("/", AuthMiddleware.requireAuth, moduleAccess, validate({ query: ModuleListQuerySchema }), controller.getModules);
    router.get("/proyecto/:proyectoId", AuthMiddleware.requireAuth, moduleAccess, controller.getModulesByProject);
    router.get("/identificador/:identificador", AuthMiddleware.requireAuth, moduleAccess, controller.getModuleByIdentificador);
    router.get("/:id/submodulos", AuthMiddleware.requireAuth, moduleAccess, controller.getSubmodules);
    router.get("/:id", AuthMiddleware.requireAuth, moduleAccess, controller.getModuleById);
    router.post("/", AuthMiddleware.requireAuth, adminRoles, moduleAccess, validate({ body: CreateModuleSchema }), controller.createModule);
    router.post("/:id/submodulos", AuthMiddleware.requireAuth, adminRoles, moduleAccess, validate({ body: ModuleSubmoduleSchema }), controller.createSubmodule);
    router.patch("/:id/status", AuthMiddleware.requireAuth, adminRoles, moduleAccess, AuthMiddleware.requireModuleLevel("full", "modules"), controller.updateModuleStatus);
    router.patch("/:id/submodulos/:submoduloId", AuthMiddleware.requireAuth, adminRoles, moduleAccess, validate({ body: UpdateModuleSubmoduleSchema }), controller.updateSubmodule);
    router.patch("/:id", AuthMiddleware.requireAuth, adminRoles, moduleAccess, validate({ body: UpdateModuleSchema }), controller.updateModule);
    router.delete("/:id/submodulos/:submoduloId", AuthMiddleware.requireAuth, AuthMiddleware.requireRoles(AUTH_ROLES.SUPER), moduleAccess, controller.deleteSubmodule);
    router.delete("/:id", AuthMiddleware.requireAuth, AuthMiddleware.requireRoles(AUTH_ROLES.SUPER), moduleAccess, controller.deleteModule);

    return router;
  }
}
