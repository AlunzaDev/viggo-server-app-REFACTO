import { ConnectionHistoryQuerySchema } from "../../../domain/dtos/heartbeat/connection-history-query.dto";
import { validate } from "../../middlewares/validate.middleware";
import { Router } from "express";
import { buildConnectionHistoryController, buildHeartbeatOverviewController } from "../../dependencies";
import { AuthMiddleware } from "../../middlewares";

export class HeartbeatOverviewRoutes {
  static get routes(): Router {
    const router = Router();
    const controller = buildHeartbeatOverviewController();
    const history = buildConnectionHistoryController();

    // Same access as one parking's heartbeat (/api/local-projects/:id/heartbeat).
    router.use(AuthMiddleware.requireModules("projects", "installations"));
    router.get("/", controller.get);
    router.get("/historial", validate({ query: ConnectionHistoryQuerySchema }), history.list);
    router.get("/historial/resumen", validate({ query: ConnectionHistoryQuerySchema }), history.downtime);

    return router;
  }
}
