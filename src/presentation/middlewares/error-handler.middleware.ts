import { NextFunction, Request, Response } from "express";
import { GENERIC_ERROR_CODES } from "@alunzadev/viggo-contracts/api";
import { ErrorService } from "../helpers/error.service";

export const apiNotFoundMiddleware = (_req: Request, res: Response) =>
    ErrorService.send(res, 404, "Ruta no encontrada", GENERIC_ERROR_CODES.NOT_FOUND);

export const errorHandlerMiddleware = (error: unknown, req: Request, res: Response, next: NextFunction) => {
    if (res.headersSent || !/^\/api(?:\/|$)/i.test(req.path)) return next(error);
    return ErrorService.handleApiError(error, res);
};
