import { CreateMobileTicketSchema, ExitMobileTicketSchema, PensionPassAccessSchema, PensionPassAccessParamsSchema, TicketPaymentIntentSchema, MobileHistoryQuerySchema } from "../../../domain/dtos/mobile/mobile-operation.dto";
import { validate } from "../../middlewares/validate.middleware";
import { requireIdempotencyKey } from "../../middlewares/idempotency-key.middleware";
import { Router } from "express";
import {
  buildMobileOperationController,
  buildProjectController,
  buildMobilePensionController,
  buildMobilePensionPassController,
  buildStripePaymentController,
} from "../../dependencies";

export class MobileOperationRoutes {
  static get routes() {
    const router = Router();
    const controller = buildMobileOperationController();
    const pensionController = buildMobilePensionPassController();
    const stripeController = buildStripePaymentController();
    const projects = buildProjectController();
    const pensions = buildMobilePensionController();
    // All authenticated mobile users need active polygons to determine their current parking.
    router.get("/proyectos", projects.getMobileParkingAreas);
    router.get("/proyectos/:id", projects.getProjectById);
    // Clients have no assigned projects: the app offers the active pensions of any active project.
    router.get("/pensiones/proyecto/:proyectoId", pensions.getPensionsByProject);
    router.get("/pensiones/:id", pensions.getPensionById);
    router.post("/tickets", requireIdempotencyKey({ code: "VALIDATION_ERROR" }), validate({ body: CreateMobileTicketSchema }), controller.createTicket);
    router.get("/tickets/current", controller.getCurrentTicket);
    router.get("/tickets/history", validate({ query: MobileHistoryQuerySchema }), controller.getTicketHistory);
    router.post("/tickets/exit", requireIdempotencyKey({ code: "VALIDATION_ERROR", message: "Idempotency-Key, projectId y moduleToken son requeridos" }), validate({ body: ExitMobileTicketSchema }), controller.exitTicket);
    router.post("/tickets/:ticketId/payment-intent", requireIdempotencyKey({ code: "VALIDATION_ERROR" }), validate({ params: TicketPaymentIntentSchema }), controller.createTicketPaymentIntent);
    router.post("/tickets/:ticketId/confirm", controller.confirmTicketPayment);
    router.get("/operations/:operationId", controller.getOperation);
    router.get("/payments/history", validate({ query: MobileHistoryQuerySchema }), controller.getPaymentHistory);
    router.get("/payments/history/:paymentId", controller.getPaymentHistoryDetail);
    router.get("/pension-pass/me", pensionController.getMyPensionPasses);
    router.post("/pension-pass/precontract", requireIdempotencyKey(), pensionController.precontractPensionPass);
    router.patch("/pension-pass/:id/renew", requireIdempotencyKey(), pensionController.renewPensionPass);
    router.patch("/pension-pass/:id/contract", requireIdempotencyKey(), pensionController.contractPensionPass);
    router.get("/pension-pass/:id", pensionController.getMyPensionPassById);
    router.post("/pension-pass/:id/access", requireIdempotencyKey({ code: "VALIDATION_ERROR" }), validate({ params: PensionPassAccessParamsSchema, body: PensionPassAccessSchema }), controller.accessWithPensionPass);
    router.get("/pension-pass/:id/movements", pensionController.getMyPensionPassMovements);
    router.post("/stripe/payment-intents", requireIdempotencyKey(), stripeController.createPaymentIntent);
    return router;
  }
}
