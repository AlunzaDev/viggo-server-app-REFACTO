import type { RequestHandler } from "express";
import { parseArrayField, parseBooleanField, parseCoordinatesField } from "../helpers/multipart-fields";

const normalizeUserRequestBody = (
  body: Record<string, unknown>,
): Record<string, unknown> => {
  const normalizedBody: Record<string, unknown> = {
    ...body,
    coordinates: parseCoordinatesField(body.coordinates),
    allowedApps: parseArrayField(body.allowedApps),
    appPermissions: parseArrayField(body.appPermissions),
    parkings: parseArrayField(body.parkings),
    modules: parseArrayField(body.modules),
  };

  const google = parseBooleanField(body.google);

  if (google !== undefined) {
    normalizedBody.google = google;
  }

  const emailValidated = parseBooleanField(body.emailValidated);

  if (emailValidated !== undefined) {
    normalizedBody.emailValidated = emailValidated;
  }

  return normalizedBody;
};

export const normalizeUserBody = (update = false): RequestHandler => (req, _res, next) => {
  const body = normalizeUserRequestBody((req.body ?? {}) as Record<string, unknown>);
  if (req.file?.filename) {
    body.img = `/uploads/users/${req.file.filename}`;
  } else if (update && parseBooleanField(body.clearImage) === true) {
    body.img = "";
  }
  req.body = body;
  next();
};
