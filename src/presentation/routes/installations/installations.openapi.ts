import type { ApiDocs } from "../../openapi/document";
import { ACCESS, defineRoute, idParams, jsonBody, jsonResponse as json } from "../../openapi/common";
import { z } from "../../openapi/zod";
import { ListPageQuerySchema } from "../../openapi/payment-schemas";
import {
  InstallationConnectivitySchema,
  InstallationRequestResponseSchema,
  InstallationRequestsResponseSchema,
} from "../../openapi/installation-schemas";

const tags = ["Instalaciones"];
const access = { ...ACCESS.admin, roles: ["ADMIN_ROLE", "SUPER_ROLE"], modules: [["installations"]] };
const superAccess = { ...access, roles: ["SUPER_ROLE"] };
const fullAccess = { ...access, level: "full" as const };
const id = idParams("id");
const optionalNote = z.object({ note: z.string().optional() }).meta({ id: "InstallationOptionalNoteInput" });
const requiredNote = z.object({ note: z.string().trim().min(1) }).meta({ id: "InstallationRequiredNoteInput" });
const optionalBody = { body: { required: false, content: { "application/json": { schema: optionalNote } } } };

export const installationsDocs: ApiDocs = (registry) => {
  registry.registerPath(defineRoute({
    method: "get",
    path: "/api/installations",
    tags,
    summary: "Listar solicitudes de vinculación",
    access,
    request: { query: ListPageQuerySchema },
    responses: { 200: json(InstallationRequestsResponseSchema, "Solicitudes") },
  }));
  registry.registerPath(defineRoute({
    method: "get",
    path: "/api/installations/{installationId}/connectivity",
    tags,
    summary: "Consultar conectividad de una instalación",
    access,
    request: { params: idParams("installationId") },
    errors: [404],
    responses: { 200: json(InstallationConnectivitySchema, "Estado de conectividad") },
  }));
  registry.registerPath(defineRoute({
    method: "patch",
    path: "/api/installations/{id}/approve",
    tags,
    summary: "Aprobar una solicitud",
    access: fullAccess,
    request: { params: id, ...optionalBody },
    errors: [404],
    responses: { 200: json(InstallationRequestResponseSchema, "Solicitud aprobada") },
  }));
  registry.registerPath(defineRoute({
    method: "patch",
    path: "/api/installations/{id}/reject",
    tags,
    summary: "Rechazar una solicitud",
    access: fullAccess,
    description: "La nota es obligatoria para rechazar; se comprueba tras eliminar espacios exteriores.",
    request: { params: id, ...jsonBody(requiredNote) },
    errors: [404],
    responses: { 200: json(InstallationRequestResponseSchema, "Solicitud rechazada") },
  }));
  registry.registerPath(defineRoute({
    method: "patch",
    path: "/api/installations/{id}/unlink-temporary",
    tags,
    summary: "Desvincular temporalmente una instalación",
    access: fullAccess,
    request: { params: id, ...optionalBody },
    errors: [404],
    responses: { 200: json(InstallationRequestResponseSchema, "Solicitud desvinculada temporalmente") },
  }));
  registry.registerPath(defineRoute({
    method: "post",
    path: "/api/installations/{id}/rotate-token",
    tags,
    summary: "Solicitar la rotación del token de sincronización",
    access: fullAccess,
    description: "La instalación recibe un nuevo token en su siguiente sincronización, sin desvincularse.",
    request: { params: id },
    errors: [404],
    responses: { 202: json(InstallationRequestResponseSchema, "Rotación solicitada") },
  }));
  registry.registerPath(defineRoute({
    method: "patch",
    path: "/api/installations/{id}/unlink-permanent",
    tags,
    summary: "Desvincular permanentemente una instalación",
    access: { ...superAccess, level: "full" as const },
    request: { params: id, ...optionalBody },
    errors: [404],
    responses: { 200: json(InstallationRequestResponseSchema, "Solicitud desvinculada permanentemente") },
  }));
};
