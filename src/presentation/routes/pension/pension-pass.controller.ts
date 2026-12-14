import { Request, Response } from "express";
import type { CreatePensionPassDto } from "../../../domain/dtos/pension/create-pension-pass.dto";
import type { UpdatePensionPassDto } from "../../../domain/dtos/pension/update-pension-pass.dto";
import {
  canAccessProjectFromRequest,
  getAllowedProjectIdsFromRequest,
  isSuperAdminRequest,
} from "../../middlewares";
import { ErrorService } from "../../helpers/error.service";
import { listResponse, parsePaginationDateQuery } from "../../../application/services/shared/pagination-query";
import { PensionPassService } from "../../../application/services/pension/pension-pass.service";
import type { PensionPassPresenter } from "../../../application/services/pension/mobile-pension-pass.view";
import type { PensionPassEntity } from "../../../domain/entities/pension/pension-pass.entity";
import { envs } from "../../../config";
import { StripePlugin } from "../../../config/plugins/stripe.plugin";
import { CustomError } from "../../../domain/errors/custom.error";
import type { PaymentRepository } from "../../../domain/repositories/payments/payment.repository";
import type { PensionPassRepository } from "../../../domain/repositories/pension/pension-pass.repository";
import type { PensionRepository } from "../../../domain/repositories/pension/pension.repository";

type AuthenticatedRequest = Request & { uid?: string };

export class PensionPassController {
  constructor(
    private readonly service: PensionPassService,
    private readonly payments: PaymentRepository,
    private readonly pensionPasses: PensionPassRepository,
    private readonly pensions: PensionRepository,
    /** How the user's own passes go out: ADMIN as stored, the app with pension and parking names. */
    private readonly presentPasses: PensionPassPresenter = async (passes) => passes,
  ) {}

  private presentPass = async (pass: PensionPassEntity) => (await this.presentPasses([pass]))[0];

  createPensionPass = async (req: Request, res: Response) => {
    try {
      const dto = req.body as CreatePensionPassDto;
      const projectId = await this.service.getProjectIdByPensionId(dto.pension);
      if (!canAccessProjectFromRequest(req, projectId)) {
        throw CustomError.forbidden("Acceso denegado");
      }
      const pensionPass = await this.service.createPensionPass({
        ...dto,
        antiPassback: true,
        inParking: false,
      });
      return res.status(201).json({ pensionPass });
    } catch (error) {
      return ErrorService.handleApiError(error, res);
    }
  };

  getPensionPasses = async (req: Request, res: Response) => {
    try {
      let pensionPasses = await this.service.getPensionPasses();
      if (!isSuperAdminRequest(req)) {
        const allowed = getAllowedProjectIdsFromRequest(req);
        const batches = await Promise.all(
          allowed.map((id) => this.service.getPensionPassesByProject(id)),
        );
        const ids = new Set(batches.flat().map((pass) => pass.id));
        pensionPasses = pensionPasses.filter((pass) => ids.has(pass.id));
      }
      return res.status(200).json(listResponse(pensionPasses, req.query));
    } catch (error) {
      return ErrorService.handleApiError(error, res);
    }
  };

  getPensionPassById = async (req: Request, res: Response) => {
    try {
      const id = String(req.params.id);
      const projectId = await this.service.getProjectIdByPensionPassId(id);
      if (!canAccessProjectFromRequest(req, projectId)) {
        throw CustomError.forbidden("Acceso denegado");
      }
      return res.status(200).json({ pensionPass: await this.service.getPensionPassById(id) });
    } catch (error) {
      return ErrorService.handleApiError(error, res);
    }
  };

  getPensionPassesByPension = async (req: Request, res: Response) => {
    try {
      const pensionId = String(req.params.pensionId);
      const projectId = await this.service.getProjectIdByPensionId(pensionId);
      if (!canAccessProjectFromRequest(req, projectId)) {
        throw CustomError.forbidden("Acceso denegado");
      }
      return res.status(200).json(
        listResponse(await this.service.getPensionPassesByPension(pensionId), req.query),
      );
    } catch (error) {
      return ErrorService.handleApiError(error, res);
    }
  };

  getPensionPassesByUser = async (req: Request, res: Response) => {
    try {
      const pensionPasses = await this.service.getPensionPassesOfExistingUser(
        String(req.params.usuarioId),
      );
      return res.status(200).json(listResponse(pensionPasses, req.query));
    } catch (error) {
      return ErrorService.handleApiError(error, res);
    }
  };

  getMyPensionPasses = async (req: Request, res: Response) => {
    try {
      const uid = (req as AuthenticatedRequest).uid;
      if (!uid) throw CustomError.unauthorized("No autorizado");
      return res.status(200).json(
        listResponse(await this.presentPasses(await this.service.getPensionPassesByUser(uid)), req.query),
      );
    } catch (error) {
      return ErrorService.handleApiError(error, res);
    }
  };

  precontractPensionPass = async (req: Request, res: Response) => {
    try {
      const uid = (req as AuthenticatedRequest).uid;
      if (!uid) throw CustomError.unauthorized("No autorizado");
      const pensionId = String((req.body as { pensionId?: unknown }).pensionId ?? "");
      const contractMonths = Number((req.body as { contractMonths?: unknown }).contractMonths ?? 1);
      if (!pensionId) throw CustomError.badRequest("'pensionId' es requerido");
      return res.status(200).json({
        pensionPass: await this.presentPass(await this.service.precontractPensionPass(uid, pensionId, contractMonths, String(res.locals.idempotencyKey))),
      });
    } catch (error) {
      return ErrorService.handleApiError(error, res);
    }
  };

  renewPensionPass = async (req: Request, res: Response) => {
    try {
      const uid = (req as AuthenticatedRequest).uid;
      if (!uid) throw CustomError.unauthorized("No autorizado");
      const contractMonths = Number((req.body as { contractMonths?: unknown }).contractMonths ?? 1);
      const paymentIntentId = String(req.body?.paymentIntentId ?? "").trim();
      const operationKey = String(res.locals.idempotencyKey);
      await this.requireSucceededPayment(uid, String(req.params.id), "renewal", paymentIntentId, contractMonths, operationKey);
      return res.status(200).json({
        pensionPass: await this.presentPass(await this.service.renewPensionPass(uid, String(req.params.id), contractMonths, operationKey)),
      });
    } catch (error) {
      return ErrorService.handleApiError(error, res);
    }
  };

  contractPensionPass = async (req: Request, res: Response) => {
    try {
      const uid = (req as AuthenticatedRequest).uid;
      if (!uid) throw CustomError.unauthorized("No autorizado");
      const paymentIntentId = String(req.body?.paymentIntentId ?? "").trim();
      const operationKey = String(res.locals.idempotencyKey);
      await this.requireSucceededPayment(uid, String(req.params.id), "pension", paymentIntentId, 1, operationKey);
      return res.status(200).json({
        pensionPass: await this.presentPass(await this.service.contractPensionPass(uid, String(req.params.id), operationKey)),
      });
    } catch (error) {
      return ErrorService.handleApiError(error, res);
    }
  };

  updatePensionPass = async (req: Request, res: Response) => {
    try {
      const id = String(req.params.id);
      const currentProject = await this.service.getProjectIdByPensionPassId(id);
      if (!canAccessProjectFromRequest(req, currentProject)) {
        throw CustomError.forbidden("Acceso denegado");
      }
      const dto = req.body as UpdatePensionPassDto;
      if (dto.pension) {
        const nextProject = await this.service.getProjectIdByPensionId(dto.pension);
        if (!canAccessProjectFromRequest(req, nextProject)) {
          throw CustomError.forbidden("Acceso denegado");
        }
      }
      const pensionPass = await this.service.updatePensionPass(id, {
        name: dto.name,
        pension: dto.pension,
        idPass: dto.idPass,
        vigent: dto.vigent,
        created: dto.created,
        from: dto.from,
        to: dto.to,
        estado: dto.estado,
        usuario: dto.usuario,
      }, dto.expectedUpdatedAt);
      return res.status(200).json({ pensionPass });
    } catch (error) {
      return ErrorService.handleApiError(error, res);
    }
  };

  updatePensionPassStatus = async (req: Request, res: Response) => {
    try {
      const id = String(req.params.id);
      const projectId = await this.service.getProjectIdByPensionPassId(id);
      if (!canAccessProjectFromRequest(req, projectId)) {
        throw CustomError.forbidden("Acceso denegado");
      }
      const { estado } = req.body as { estado?: unknown };
      if (typeof estado !== "boolean") {
        throw CustomError.badRequest("'estado' debe ser boolean");
      }
      return res.status(200).json({
        pensionPass: await this.service.updatePensionPassStatus(id, estado),
      });
    } catch (error) {
      return ErrorService.handleApiError(error, res);
    }
  };

  deletePensionPass = async (req: Request, res: Response) => {
    try {
      const id = String(req.params.id);
      const projectId = await this.service.getProjectIdByPensionPassId(id);
      if (!canAccessProjectFromRequest(req, projectId)) {
        throw CustomError.forbidden("Acceso denegado");
      }
      const uid = String((req as AuthenticatedRequest).uid ?? "");
      const reason = String(req.body?.reason ?? "Cancelacion administrativa").trim();
      return res.status(200).json({ pensionPass: await this.service.deletePensionPass(id, uid, reason) });
    } catch (error) {
      return ErrorService.handleApiError(error, res);
    }
  };

  getMyPensionPassMovements = async (req: Request, res: Response) => {
    try {
      const uid = (req as AuthenticatedRequest).uid;
      if (!uid) throw CustomError.unauthorized("No autorizado");
      const { page, limit, from, to } = parsePaginationDateQuery(req.query);
      if (from !== undefined && to !== undefined && from > to) throw CustomError.badRequest("Rango de fechas invalido");
      const result = await this.service.getMyPensionPassMovements(uid, String(req.params.id), { page, limit, from, to });
      return res.status(200).json({ items: result.movements, total: result.total });
    } catch (error) {
      return ErrorService.handleApiError(error, res);
    }
  };

  getMyPensionPassById = async (req: Request, res: Response) => {
    try {
      const uid = (req as AuthenticatedRequest).uid;
      if (!uid) throw CustomError.unauthorized("No autorizado");
      const pensionPass = await this.service.getPensionPassById(String(req.params.id));
      if (pensionPass.usuario !== uid) throw CustomError.notFound("PensionPass no encontrado");
      return res.status(200).json({ pensionPass: await this.presentPass(pensionPass) });
    } catch (error) {
      return ErrorService.handleApiError(error, res);
    }
  };

  private async requireSucceededPayment(
    userId: string,
    pensionPassId: string,
    type: "pension" | "renewal",
    paymentIntentId: string,
    months: number,
    operationKey: string,
  ) {
    if (!paymentIntentId) throw CustomError.badRequest("paymentIntentId es requerido");
    const payment = await this.payments.findRecordForUser({
      userId,
      type,
      stripePaymentIntentId: paymentIntentId,
      referenceId: pensionPassId,
    });
    if (!payment) throw CustomError.forbidden("El pago no pertenece a esta operacion de pension");
    const pass = await this.pensionPasses.findById(pensionPassId);
    const pension = pass ? await this.pensions.findById(pass.pension) : null;
    const expectedAmount = Number(pension?.precio) * months;
    if (!Number.isInteger(months) || months < 1 || months > 24 || !Number.isFinite(expectedAmount) || Number(payment.amount) !== expectedAmount) {
      throw CustomError.conflict("El monto pagado no corresponde a la vigencia solicitada");
    }
    const status = envs.STRIPE_MOCK_ENABLED || !envs.STRIPE_ENABLED
      ? "succeeded"
      : (await StripePlugin.client.paymentIntents.retrieve(paymentIntentId)).status;
    if (status !== "succeeded") throw CustomError.conflict("Stripe aun no confirma el pago");
    await this.payments.markSucceeded(payment.id, { rawProviderStatus: status, paidAt: Date.now() });
    const claimed = await this.payments.claimForOperation(payment.id, operationKey, Date.now());
    if (!claimed) throw CustomError.conflict("Este pago ya fue aplicado a otra operacion");
  }
}
