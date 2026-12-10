import { Response } from "express";
import { MulterError } from "multer";
import { buildApiErrorBody, GENERIC_ERROR_CODES } from "@alunzadev/viggo-contracts/api";
import { CustomError } from "../../domain/errors/custom.error";
import { PAYLOAD_TOO_LARGE } from "../../domain/errors/http-error-codes";
import { translatePrismaError } from "../../infrastructure/datasources/postgres/prisma-errors";
import { logger } from "../../config/plugins/logger.plugin";

const INTERNAL_ERROR_MESSAGE = "Ocurrió un error inesperado";

const MULTER_MESSAGES: Partial<Record<MulterError["code"], string>> = {
    LIMIT_FILE_SIZE: "El archivo excede el tamaño permitido",
    LIMIT_FILE_COUNT: "Se enviaron demasiados archivos",
    LIMIT_UNEXPECTED_FILE: "Campo de archivo no esperado",
};

const normalizeDetails = (details: unknown): object | null => {
    if (Array.isArray(details)) return { items: details };
    return details !== null && typeof details === "object" ? details : null;
};

const toApiError = (error: unknown): CustomError => {
    if (error instanceof CustomError) return error;

    const type = (error as { type?: unknown } | null)?.type;
    if (type === "entity.parse.failed") {
        return CustomError.badRequest("El cuerpo de la solicitud no es JSON válido");
    }
    if (type === "entity.too.large") {
        return new CustomError(413, "El cuerpo de la solicitud es demasiado grande", PAYLOAD_TOO_LARGE);
    }
    if (error instanceof MulterError) {
        const oversized = error.code === "LIMIT_FILE_SIZE";
        return new CustomError(
            oversized ? 413 : 400,
            MULTER_MESSAGES[error.code] ?? "Archivo inválido",
            oversized ? PAYLOAD_TOO_LARGE : GENERIC_ERROR_CODES.BAD_REQUEST,
            { code: error.code },
        );
    }

    return CustomError.fromUnknown(translatePrismaError(error));
};

const logServerError = (res: Response, statusCode: number, cause?: unknown) => {
    logger.error("Error de la API", {
        method: res.req?.method,
        path: res.req?.originalUrl?.split("?")[0],
        status: statusCode,
        ...(cause === undefined ? {} : { error: cause }),
    });
};

export class ErrorService {
    static send(res: Response, statusCode: number, message: string, code: string, details?: unknown) {
        return ErrorService.respond(res, statusCode, message, code, details);
    }

    static handleApiError(error: unknown, res: Response) {
        const customError = toApiError(error);
        return ErrorService.respond(res, customError.statusCode, customError.message, customError.code, customError.details, error);
    }

    private static respond(res: Response, statusCode: number, message: string, code: string, details: unknown, cause?: unknown) {
        if (statusCode >= 500) logServerError(res, statusCode, cause);
        return res.status(statusCode).json(buildApiErrorBody(
            statusCode,
            statusCode === 500 ? INTERNAL_ERROR_MESSAGE : message,
            code,
            statusCode === 500 ? null : normalizeDetails(details),
        ));
    }
}
