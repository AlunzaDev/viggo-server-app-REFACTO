import { Router } from "express";
import { buildStripeWebhookController } from "../../dependencies";

export class StripeWebhookRoutes {
  static get routes() {
    const router = Router();
    const controller = buildStripeWebhookController();
    const signedHandler = Object.defineProperty(controller.handle, "requiresStripeSignature", { value: true });
    router.post("/", signedHandler);
    return router;
  }
}
