import type { RequestHandler } from "express";

export const normalizeProviderBody: RequestHandler = (req, _res, next) => {
  req.body = { ...req.body, ...(req.file?.filename ? { logo: `/uploads/providers/${req.file.filename}` } : {}) };
  next();
};
