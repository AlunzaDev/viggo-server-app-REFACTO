import { Prisma } from "../../../generated/prisma/client";
import { CustomError } from "../../../domain/errors/custom.error";
import { UniqueConstraintError } from "../../../domain/errors/unique-constraint.error";

export { isUuid } from "../../../domain/helpers/uuid";

const uniqueFields = (error: Prisma.PrismaClientKnownRequestError): string[] => {
  const meta = (error.meta ?? {}) as Record<string, unknown>;
  const driverAdapterError = meta.driverAdapterError && typeof meta.driverAdapterError === "object"
    ? meta.driverAdapterError as Record<string, unknown>
    : {};
  const cause = driverAdapterError.cause && typeof driverAdapterError.cause === "object"
    ? driverAdapterError.cause as Record<string, unknown>
    : {};
  const constraint = cause.constraint && typeof cause.constraint === "object"
    ? cause.constraint as Record<string, unknown>
    : {};
  const target = meta.target ?? constraint.fields;
  if (Array.isArray(target)) return target.map(String);
  if (typeof target === "string") return [target];

  // With the pg driver adapter Prisma 7 only reports the index, e.g. "usuarios_correo_key":
  // strip the table prefix and the suffix to get the column(s).
  const index = String(constraint.index ?? "");
  const table = String(cause.table ?? "");
  if (index && table && index.startsWith(`${table}_`)) {
    const columns = index.slice(table.length + 1).replace(/_(key|pkey)$/, "");
    return columns ? [columns] : [];
  }
  return index ? [index] : [];
};

export interface PrismaErrorContext {
  /** Error to raise when a foreign key is violated (invalid reference or record still in use). */
  foreignKey?: CustomError;
  /** Error to raise when the record to update or delete is not found (P2025). */
  notFound?: CustomError;
}

/**
 * Translates Prisma errors into domain errors so callers never depend on Prisma codes:
 * P2002 -> UniqueConstraintError, P2003 -> the given CustomError (409 by default).
 */
export const translatePrismaError = (error: unknown, context: PrismaErrorContext = {}): unknown => {
  if (!(error instanceof Prisma.PrismaClientKnownRequestError)) return error;

  if (error.code === "P2002") return new UniqueConstraintError(uniqueFields(error));
  if (error.code === "P2003") {
    return context.foreignKey ?? CustomError.conflict("El registro está relacionado con otros datos");
  }
  if (error.code === "P2025" && context.notFound) return context.notFound;
  return error;
};

/** Runs a Prisma call and rethrows its errors as domain errors. */
export const withPrismaErrors = async <T>(run: () => Promise<T>, context?: PrismaErrorContext): Promise<T> => {
  try {
    return await run();
  } catch (error) {
    throw translatePrismaError(error, context);
  }
};

export const toEpochMs = (value: Date | null | undefined): number | undefined =>
  value ? value.getTime() : undefined;

export const fromEpochMs = (value: number | null | undefined): Date | null | undefined =>
  value === undefined ? undefined : value === null ? null : new Date(value);

/**
 * `where` of an update that only applies while the row still has the `updatedAt` the client read,
 * so the check and the write are one statement. Pair it with `versionedErrors`.
 */
export const versionedWhere = (id: string, expectedUpdatedAt?: number) =>
  expectedUpdatedAt === undefined ? { id } : { id, updatedAt: new Date(expectedUpdatedAt) };

/** A versioned update that matches no row means someone else saved first. */
export const versionedErrors = (expectedUpdatedAt?: number): PrismaErrorContext =>
  expectedUpdatedAt === undefined ? {} : { notFound: CustomError.concurrentUpdate() };
