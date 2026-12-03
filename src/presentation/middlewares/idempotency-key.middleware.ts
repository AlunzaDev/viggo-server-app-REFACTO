import type { RequestHandler } from "express";
import { ErrorService } from "../helpers/error.service";

const IDEMPOTENCY_KEY = /^[A-Za-z0-9._:-]{16,128}$/;

type IdempotencyKeyOptions = { message?: string; code?: string };

export const requireIdempotencyKey = ({
  message = "Idempotency-Key invalida",
  code = "BAD_REQUEST",
}: IdempotencyKeyOptions = {}): RequestHandler => (req, res, next) => {
  const key = String(req.header("Idempotency-Key") ?? "").trim();
  if (!IDEMPOTENCY_KEY.test(key)) {
    return ErrorService.send(res, 400, message, code);
  }
  res.locals.idempotencyKey = key;
  next();
};
