import { SyncEventSchema, HeartbeatSnapshotSchema, InstallationLinkRequestSchema, AccessUserEmailParamsSchema, AccessUserPhoneParamsSchema, AccessUserLookupSchema } from "../../../domain/dtos/sync/sync.dto";
import { validate } from "../../middlewares/validate.middleware";
import { Router } from "express";
import { buildSyncController, buildReleasesController } from "../../dependencies";
import { failedAuthLimiter, rateLimitMiddleware } from "../../middlewares/rate-limit.middleware";
import { requireInstallationAuth, requireLinkTokenAuth } from "../../middlewares/sync-auth.middleware";

export class SyncRoutes {
  static get routes(): Router {
    const router = Router();
    const controller = buildSyncController();

    // Linking: authenticated with the project's link token (the project comes from the token).
    // These routes are public, so guessing tokens is limited per address across all three;
    // an installation polling its status with a valid token is never counted.
    const linkTokenGuesses = failedAuthLimiter({
      windowMs: 15 * 60 * 1000,
      maxFailures: 10,
      message: "Demasiados tokens de vinculacion invalidos. Intenta de nuevo mas tarde.",
    });
    // A valid token still cannot flood the approval queue with requests.
    const linkRequests = rateLimitMiddleware({ windowMs: 60 * 60 * 1000, maxRequests: 30 });
    router.post("/installation-link/preview", linkTokenGuesses, requireLinkTokenAuth, controller.previewInstallationLink);
    router.post("/installation-requests", linkTokenGuesses, linkRequests, requireLinkTokenAuth, validate({ body: InstallationLinkRequestSchema, unknownBody: "ignore" }), controller.requestInstallationLink);
    router.get("/installation-request/status", linkTokenGuesses, requireLinkTokenAuth, controller.getInstallationRequestStatus);

    // Operation: authenticated with the installation's own sync token, scoped to its project.
    router.use(requireInstallationAuth);
    router.get("/status", controller.status);
    router.post("/sync-token/rotate", controller.rotateSyncToken);
    router.get("/mobile-commands/next", controller.claimNextMobileCommand);
    router.post("/mobile-commands/:operationId/complete", controller.completeMobileCommand);
    router.get("/configuration/:proyectoId", controller.getConfiguration);
    router.get("/access-snapshot/:proyectoId", controller.getAccessSnapshot);
    router.get("/access-user/by-correo/:correo", validate({ params: AccessUserEmailParamsSchema, query: AccessUserLookupSchema }), controller.getAccessUserByCorreo);
    router.get("/access-user/by-telefono/:telefono", validate({ params: AccessUserPhoneParamsSchema, query: AccessUserLookupSchema }), controller.getAccessUserByTelefono);
    router.post("/heartbeat-snapshot", validate({ body: HeartbeatSnapshotSchema, unknownBody: "ignore" }), controller.receiveHeartbeatSnapshot);
    // The versions this installation and its vending machines should run (REFACTO#67).
    router.get("/releases", buildReleasesController().desiredForInstallation);
    router.post("/events", validate({ body: SyncEventSchema, unknownBody: "ignore" }), controller.receiveEvent);

    return router;
  }
}
