import type { RequestHandler } from "express";
import { parseBooleanField, parseCoordinatesField, parseJsonField } from "../helpers/multipart-fields";

const normalizeProjectRequestBody = (body: Record<string, unknown>) => {
  const normalizedBody: Record<string, unknown> = {
    ...body,
    coordinates: parseCoordinatesField(body.coordinates),
    remoteSupport: parseJsonField(body.remoteSupport),
  };

  const estado = parseBooleanField(body.estado);
  if (estado !== undefined) {
    normalizedBody.estado = estado;
  }

  return normalizedBody;
};

export const normalizeProjectBody = (update = false): RequestHandler => (req, _res, next) => {
  const body = normalizeProjectRequestBody((req.body ?? {}) as Record<string, unknown>);
  if (req.file?.filename) body.img = `/uploads/projects/${req.file.filename}`;
  else if (update && parseBooleanField(body.clearImage) === true) body.img = "";
  req.body = body;
  next();
};
