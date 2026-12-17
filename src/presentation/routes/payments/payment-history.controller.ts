import { Request, Response } from "express";
import { ErrorService } from "../../helpers/error.service";
import { CustomError } from "../../../domain/errors/custom.error";
import { PaymentHistoryService } from "../../../application/services/payments/payment-history.service";
import { projectAccessFromRequest } from "../../middlewares/auth.middleware";

type AuthenticatedRequest = Request & { uid?: string };

export class PaymentHistoryController {
  constructor(private readonly paymentHistoryService: PaymentHistoryService) {}

  getHistory = async (req: Request, res: Response) => {
    try {
      const userId = (req as AuthenticatedRequest).uid;
      if (!userId) throw CustomError.unauthorized("No autorizado");

      const response = await this.paymentHistoryService.getHistory(
        userId,
        req.query,
      );

      return res.status(200).json(response);
    } catch (error) {
      return ErrorService.handleApiError(error, res);
    }
  };

  listAll = async (req: Request, res: Response) => {
    try {
      const response = await this.paymentHistoryService.listAll(
        req.query,
        projectAccessFromRequest(req),
      );

      return res.status(200).json(response);
    } catch (error) {
      return ErrorService.handleApiError(error, res);
    }
  };

  getPaymentDetail = async (req: Request, res: Response) => {
    try {
      const userId = (req as AuthenticatedRequest).uid;
      if (!userId) throw CustomError.unauthorized("No autorizado");

      const payment = await this.paymentHistoryService.getPaymentDetail(
        userId,
        String(req.params.paymentId),
      );

      return res.status(200).json({ payment });
    } catch (error) {
      return ErrorService.handleApiError(error, res);
    }
  };
}
