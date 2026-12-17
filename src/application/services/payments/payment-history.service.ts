import { CustomError } from "../../../domain/errors/custom.error";
import { PaymentRepository } from "../../../domain/repositories/payments/payment.repository";
import { canAccessProject, type ProjectAccess } from "../../../domain/entities/auth/project-access";
import { isUuid } from "../../../domain/helpers/uuid";
import { parsePaginationDateQuery } from "../shared/pagination-query";

type PaymentType = "ticket" | "pension" | "renewal" | "external";
type PaymentStatus = "succeeded" | "pending" | "failed" | "refunded";

interface PaymentHistoryFilters {
  page?: unknown;
  limit?: unknown;
  type?: unknown;
  status?: unknown;
  search?: unknown;
  from?: unknown;
  to?: unknown;
  projectId?: unknown;
}

const paymentTypes = new Set<PaymentType>(["ticket", "pension", "renewal", "external"]);
const paymentStatuses = new Set<PaymentStatus>([
  "succeeded",
  "pending",
  "failed",
  "refunded",
]);

export class PaymentHistoryService {
  constructor(private readonly paymentRepository: PaymentRepository) {}

  async getHistory(userId: string, filters: PaymentHistoryFilters) {
    const { page, limit, from, to } = parsePaginationDateQuery(filters);
    const type = this.parseEnum(filters.type, paymentTypes, "type");
    const status = this.parseEnum(filters.status, paymentStatuses, "status");
    const search =
      typeof filters.search === "string" ? filters.search.trim() : undefined;

    const [total, payments] = await Promise.all([
      this.paymentRepository.countByUser(userId, {
        type,
        status,
        search,
        from,
        to,
      }),
      this.paymentRepository.getByUser(userId, {
        page,
        limit,
        type,
        status,
        search,
        from,
        to,
      }),
    ]);

    return { items: payments, total };
  }

  /** Every user's payments, limited to the projects the caller may see. */
  async listAll(filters: PaymentHistoryFilters, access: ProjectAccess) {
    const { page, limit, ...criteria } = this.parseFilters(filters);
    const projectId = this.parseProjectId(filters.projectId);

    if (projectId && !canAccessProject(access, projectId)) {
      throw CustomError.forbidden("Acceso denegado");
    }

    const [total, payments] = await Promise.all([
      this.paymentRepository.countAll({ ...criteria, projectId }, access),
      this.paymentRepository.getAll({ page, limit, ...criteria, projectId }, access),
    ]);

    return { items: payments, total };
  }

  async getPaymentDetail(userId: string, paymentId: string) {
    const payment = await this.paymentRepository.findById(paymentId);

    if (!payment || payment.user !== userId) {
      throw CustomError.notFound("Pago no encontrado");
    }

    return payment;
  }

  private parseFilters(filters: PaymentHistoryFilters) {
    const { page, limit, from, to } = parsePaginationDateQuery(filters);
    const type = this.parseEnum(filters.type, paymentTypes, "type");
    const status = this.parseEnum(filters.status, paymentStatuses, "status");
    const search =
      typeof filters.search === "string" ? filters.search.trim() : undefined;
    return { page, limit, type, status, search, from, to };
  }

  private parseProjectId(value: unknown): string | undefined {
    if (value === undefined) return undefined;
    if (!isUuid(value)) throw CustomError.badRequest("projectId invalido");
    return value;
  }

  private parseEnum<T extends string>(
    value: unknown,
    allowedValues: Set<T>,
    field: string,
  ): T | undefined {
    if (value === undefined) return undefined;
    if (typeof value !== "string" || !allowedValues.has(value as T)) {
      throw CustomError.badRequest(`Valor invalido para '${field}'`);
    }

    return value as T;
  }
}
