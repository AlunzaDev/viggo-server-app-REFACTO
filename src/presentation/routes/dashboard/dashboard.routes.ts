import { DashboardQuerySchema } from "../../../domain/dtos/dashboard/dashboard-query.dto";
import { validate } from "../../middlewares/validate.middleware";
import { Router } from "express";
import { buildDashboardController } from "../../dependencies";
import { AuthMiddleware } from "../../middlewares";

export class DashboardRoutes {
  static get routes() {
    const router = Router();
    const controller = buildDashboardController();

    router.get("/", AuthMiddleware.requireModules("payments"), validate({ query: DashboardQuerySchema }), controller.getMetrics);
    return router;
  }
}
