import { CreatePensionPassSchema } from "../../../domain/dtos/pension/create-pension-pass.dto";
import { UpdatePensionPassSchema } from "../../../domain/dtos/pension/update-pension-pass.dto";
import { validate } from "../../middlewares/validate.middleware";
import { requireIdempotencyKey } from "../../middlewares/idempotency-key.middleware";
import { Router } from "express";
import { AUTH_ROLES } from "../../../domain/constants";
import { buildPensionPassController } from "../../dependencies";
import { AuthMiddleware } from "../../middlewares";

export class PensionPassRoutes {
  static get routes(): Router {
    const router = Router();
    const controller = buildPensionPassController();
    const adminRoles = AuthMiddleware.requireRoles(AUTH_ROLES.ADMIN, AUTH_ROLES.SUPER);
    const access = AuthMiddleware.requireModules("pensionPasses");

    router.get("/", AuthMiddleware.requireAuth, access, controller.getPensionPasses);
    router.get("/me", AuthMiddleware.requireAuth, access, controller.getMyPensionPasses);
    router.get("/pension/:pensionId", AuthMiddleware.requireAuth, access, controller.getPensionPassesByPension);
    router.get("/usuario/:usuarioId", AuthMiddleware.requireAuth, adminRoles, access, controller.getPensionPassesByUser);
    router.post("/precontract", AuthMiddleware.requireAuth, access, requireIdempotencyKey(), controller.precontractPensionPass);
    router.patch("/:id/renew", AuthMiddleware.requireAuth, access, requireIdempotencyKey(), controller.renewPensionPass);
    router.patch("/:id/contract", AuthMiddleware.requireAuth, access, requireIdempotencyKey(), controller.contractPensionPass);
    router.get("/:id", AuthMiddleware.requireAuth, access, controller.getPensionPassById);
    router.post("/", AuthMiddleware.requireAuth, adminRoles, access, validate({ body: CreatePensionPassSchema }), controller.createPensionPass);
    router.patch("/:id/status", AuthMiddleware.requireAuth, adminRoles, access, AuthMiddleware.requireModuleLevel("full", "pensionPasses"), controller.updatePensionPassStatus);
    router.patch("/:id", AuthMiddleware.requireAuth, adminRoles, access, validate({ body: UpdatePensionPassSchema }), controller.updatePensionPass);
    router.patch("/:id/cancel", AuthMiddleware.requireAuth, AuthMiddleware.requireRoles(AUTH_ROLES.SUPER), access, AuthMiddleware.requireModuleLevel("full", "pensionPasses"), controller.deletePensionPass);

    return router;
  }
}
