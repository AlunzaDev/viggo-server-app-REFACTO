import { docsRoutes } from "../openapi/docs.routes";
import { DashboardRoutes } from "./dashboard/dashboard.routes";
import { StatisticsRoutes } from "./statistics/statistics.routes";
import { externalPaymentRoutes } from "./external-payment/external-payment.routes";
import { externalPaymentAdminRoutes } from "./external-payment/external-payment-admin.routes";
import { Router } from "express";

import { USER_APPS } from "../../domain/constants";

import { AuthMiddleware } from "../middlewares";

import { AuthRoutes } from "./auth/auth.routes";
import { PermissionProfileRoutes } from "./auth/permission-profile.routes";
import { UserRoutes } from "./auth/user.routes";

import { InstallationsRoutes } from "./installations/installations.routes";
import { LocalProjectsRoutes } from "./local-projects/local-projects.routes";
import { HeartbeatOverviewRoutes } from "./heartbeat/heartbeat-overview.routes";
import { OccupancyOverviewRoutes } from "./occupancy/occupancy-overview.routes";
import { PushRoutes } from "./push/push.routes";
import { ReleasesRoutes } from "./releases/releases.routes";

import { ModuleRoutes } from "./parking/module.routes";
import { ProjectRoutes } from "./parking/project.routes";
import { PaymentProviderRoutes } from "./parking/payment-provider.routes";

import { PaymentRoutes } from "./payments/payment.routes";
import { StripePaymentRoutes } from "./payments/stripe-payment.routes";

import { PensionPassRoutes } from "./pension/pension-pass.routes";
import { PensionRoutes } from "./pension/pension.routes";

import { SyncRoutes } from "./sync/sync.routes";
import { MobileOperationRoutes } from "./mobile/mobile-operation.routes";
import { MobileOperationAdminRoutes } from "./mobile/mobile-operation-admin.routes";
import { StripeWebhookRoutes } from "./payments/stripe-webhook.routes";
import { HealthRoutes } from "./health/health.routes";
import { OperationalIncidentRoutes } from "./incidents/operational-incident.routes";
import { TicketLabRoutes } from "./dev/ticket-lab.routes";
import { mailPreviewRoutes } from "./dev/mail-preview.routes";
import { envs } from "../../config";

export class AppRoutes {
  static get routes(): Router {
    const router = Router();

    router.use("/api", docsRoutes());

    const requireAdminApp = AuthMiddleware.requireApps(USER_APPS.ADMIN_WEB);

    router.get("/api/ping", (_req, res) => {
      res.status(200).json({
        service: "viggo-administrativo",
        status: "ok",
        message: "pong",
      });
    });
    router.use("/api/dashboard", AuthMiddleware.requireAuth, requireAdminApp, DashboardRoutes.routes);
    router.use("/api/estadisticas", AuthMiddleware.requireAuth, requireAdminApp, StatisticsRoutes.routes);
    router.use("/api/health", HealthRoutes.routes);
    if (!envs.PROD) {
      router.use("/api/dev/ticket-lab", TicketLabRoutes.routes);
      router.use("/api/dev/mail-preview", mailPreviewRoutes());
    }
    router.use("/api/auth", AuthRoutes.routes);
    router.use("/api/stripe/webhook", StripeWebhookRoutes.routes);
    router.use("/api/sync", SyncRoutes.routes);
    router.use("/api/admin/external-payments", externalPaymentAdminRoutes());
    router.use(
      "/api/external-payments",
      AuthMiddleware.requireAuth,
      AuthMiddleware.requireApps(USER_APPS.OPERATIVE_MOBILE),
      externalPaymentRoutes(),
    );
    router.use(
      "/api/mobile",
      AuthMiddleware.requireAuth,
      AuthMiddleware.requireApps(USER_APPS.OPERATIVE_MOBILE),
      MobileOperationRoutes.routes,
    );
    router.use(
      "/api/mobile-operations",
      AuthMiddleware.requireAuth,
      requireAdminApp,
      MobileOperationAdminRoutes.routes,
    );
    router.use(
      "/api/operational-incidents",
      AuthMiddleware.requireAuth,
      requireAdminApp,
      OperationalIncidentRoutes.routes,
    );
    router.use(
      "/api/usuarios",
      AuthMiddleware.requireAuth,
      requireAdminApp,
      UserRoutes.routes,
    );
    router.use(
      "/api/permission-profiles",
      AuthMiddleware.requireAuth,
      requireAdminApp,
      PermissionProfileRoutes.routes,
    );
    router.use(
      "/api/proyectos",
      AuthMiddleware.requireAuth,
      requireAdminApp,
      ProjectRoutes.routes,
    );
    router.use(
      "/api/payment-providers",
      AuthMiddleware.requireAuth,
      requireAdminApp,
      PaymentProviderRoutes.routes,
    );
    router.use(
      "/api/modulos",
      AuthMiddleware.requireAuth,
      requireAdminApp,
      ModuleRoutes.routes,
    );
    router.use(
      "/api/pensiones",
      AuthMiddleware.requireAuth,
      requireAdminApp,
      PensionRoutes.routes,
    );
    router.use(
      "/api/pension-pass",
      AuthMiddleware.requireAuth,
      requireAdminApp,
      PensionPassRoutes.routes,
    );
    router.use(
      "/api/payments",
      AuthMiddleware.requireAuth,
      requireAdminApp,
      PaymentRoutes.routes,
    );
    router.use(
      "/api/stripe",
      AuthMiddleware.requireAuth,
      requireAdminApp,
      StripePaymentRoutes.routes,
    );
    router.use(
      "/api/installations",
      AuthMiddleware.requireAuth,
      requireAdminApp,
      InstallationsRoutes.routes,
    );
    router.use(
      "/api/local-projects",
      AuthMiddleware.requireAuth,
      requireAdminApp,
      LocalProjectsRoutes.routes,
    );
    router.use(
      "/api/heartbeat",
      AuthMiddleware.requireAuth,
      requireAdminApp,
      HeartbeatOverviewRoutes.routes,
    );
    router.use(
      "/api/ocupacion",
      AuthMiddleware.requireAuth,
      requireAdminApp,
      OccupancyOverviewRoutes.routes,
    );
    router.use(
      "/api/push",
      AuthMiddleware.requireAuth,
      requireAdminApp,
      PushRoutes.routes,
    );
    router.use(
      "/api/releases",
      AuthMiddleware.requireAuth,
      requireAdminApp,
      ReleasesRoutes.routes,
    );
    return router;
  }
}
