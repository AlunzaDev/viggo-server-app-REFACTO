import type { Response } from "express";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Prisma } from "../../src/generated/prisma/client";
import { CustomError } from "../../src/domain/errors/custom.error";
import { ErrorService } from "../../src/presentation/helpers/error.service";
import { logger } from "../../src/config/plugins/logger.plugin";

const response = () => {
    const json = vi.fn();
    const status = vi.fn().mockReturnValue({ json });
    const res = { status, req: { method: "GET", originalUrl: "/api/test?token=secret" } } as unknown as Response;
    return { res, status, json };
};

afterEach(() => vi.restoreAllMocks());

describe("ErrorService", () => {
    it("construye el contrato completo y conserva el código propio", () => {
        const { res, status, json } = response();
        ErrorService.handleApiError(CustomError.conflict("Conflicto", { request: "123" }, "SYNC_PROJECT_MISMATCH"), res);
        expect(status).toHaveBeenCalledWith(409);
        expect(json).toHaveBeenCalledWith({
            ok: false, statusCode: 409, message: "Conflicto", error: "Conflicto",
            code: "SYNC_PROJECT_MISMATCH", details: { request: "123" },
        });
    });

    it.each([
        [undefined, null], [null, null], ["texto", null], [42, null], [true, null],
        [["a", "b"], { items: ["a", "b"] }], [{ missingProject: true }, { missingProject: true }],
    ])("normaliza details: %j", (details, expected) => {
        const { res, json } = response();
        ErrorService.send(res, 400, "Solicitud inválida", "BAD_REQUEST", details);
        expect(json).toHaveBeenCalledWith(expect.objectContaining({ details: expected }));
    });

    it("oculta detalles inesperados al cliente y registra la ruta sin query con el error original", () => {
        const log = vi.spyOn(logger, "error").mockImplementation(() => {});
        const { res, status, json } = response();
        const original = new Error("secret interno");
        ErrorService.handleApiError(original, res);
        expect(status).toHaveBeenCalledWith(500);
        expect(json).toHaveBeenCalledWith({
            ok: false, statusCode: 500, message: "Ocurrió un error inesperado",
            error: "Ocurrió un error inesperado", code: "UNHANDLED_ERROR", details: null,
        });
        expect(log).toHaveBeenCalledTimes(1);
        expect(log).toHaveBeenCalledWith("Error de la API", { method: "GET", path: "/api/test", status: 500, error: original });
    });

    it("sanitiza también un 500 enviado directamente", () => {
        vi.spyOn(logger, "error").mockImplementation(() => {});
        const { res, json } = response();
        ErrorService.send(res, 500, "Interno", "INTERNAL_ERROR", { reason: "secret" });
        expect(json).toHaveBeenCalledWith(expect.objectContaining({ message: "Ocurrió un error inesperado", details: null }));
    });

    it("conserva mensaje y detalles de un 503 de negocio", () => {
        vi.spyOn(logger, "error").mockImplementation(() => {});
        const { res, status, json } = response();
        ErrorService.handleApiError(CustomError.serviceUnavailable("Sin conexión", { retry: true }, "PARKING_OFFLINE"), res);
        expect(status).toHaveBeenCalledWith(503);
        expect(json).toHaveBeenCalledWith(expect.objectContaining({ message: "Sin conexión", error: "Sin conexión", code: "PARKING_OFFLINE", details: { retry: true } }));
    });

    it.each([
        ["JsonWebTokenError", "UNAUTHORIZED"], ["TokenExpiredError", "TOKEN_EXPIRED"],
    ])("traduce %s", (name, code) => {
        const { res, status, json } = response();
        ErrorService.handleApiError(Object.assign(new Error("jwt"), { name }), res);
        expect(status).toHaveBeenCalledWith(401);
        expect(json).toHaveBeenCalledWith(expect.objectContaining({ code, statusCode: 401 }));
    });

    it.each([
        ["P2002", 400, "DUPLICATE_KEY"], ["P2003", 409, "CONFLICT"],
    ] as const)("reutiliza la traducción Prisma de %s", (code, httpStatus, apiCode) => {
        const { res, status, json } = response();
        ErrorService.handleApiError(new Prisma.PrismaClientKnownRequestError("db error", {
            code, clientVersion: "test", meta: { target: ["correo"] },
        }), res);
        expect(status).toHaveBeenCalledWith(httpStatus);
        expect(json).toHaveBeenCalledWith(expect.objectContaining({ code: apiCode, statusCode: httpStatus }));
    });
});
