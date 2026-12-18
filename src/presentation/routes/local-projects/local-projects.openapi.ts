import type { ApiDocs } from "../../openapi/document";
import { ACCESS, ApiErrorSchema, defineRoute, idParams, jsonBody, jsonResponse as json } from "../../openapi/common";
import { z } from "../../openapi/zod";
import {
  LocalDeviceBindingResponseSchema,
  LocalHeartbeatConflictSchema,
  LocalHeartbeatResponseSchema,
  LocalHeartbeatUnavailableSchema,
  LocalRemoteErrorSchema,
  LocalSnapshotResponseSchema,
} from "../../openapi/installation-schemas";

const tags = ["Proyectos locales"];
const access = { ...ACCESS.admin, modules: [["installations", "projects"]] };
const project = idParams("projectId");
const moduleParams = idParams("projectId", "moduleId");
const snapshotQuery = z.object({ from: z.string().optional(), to: z.string().optional() });
const bindingInput = z.object({ fingerprint: z.string().optional(), notes: z.string().optional() }).meta({ id: "LocalDeviceBindingInput" });
const localOrCommonError = z.union([
  LocalRemoteErrorSchema,
  z.strictObject({ ...ApiErrorSchema.shape, details: z.null() }),
]);
const remoteErrors = {
  400: json(localOrCommonError, "Datos inválidos"),
  401: json(localOrCommonError, "Sin autorización"),
  403: json(localOrCommonError, "Acceso denegado"),
  404: json(localOrCommonError, "Recurso no encontrado"),
  409: json(localOrCommonError, "Conflicto"),
  413: json(localOrCommonError, "Cuerpo demasiado grande"),
  429: json(localOrCommonError, "Límite de solicitudes excedido"),
  502: json(LocalRemoteErrorSchema, "Error del servicio local"),
  503: json(LocalRemoteErrorSchema, "Servicio local no disponible"),
  "4XX": json(LocalRemoteErrorSchema, "Otro error de cliente devuelto por OPERATIVO"),
  "5XX": json(LocalRemoteErrorSchema, "Otro error de servidor devuelto por OPERATIVO"),
};

export const localProjectsDocs: ApiDocs = (registry) => {
  registry.registerPath(defineRoute({
    method: "get",
    path: "/api/local-projects/{projectId}/snapshot",
    tags,
    summary: "Consultar el histórico del proyecto",
    access,
    description: "Resumen histórico desde los espejos en la nube. from y to se interpretan como milisegundos desde Unix epoch.",
    request: { params: project, query: snapshotQuery },
    responses: {
      200: json(LocalSnapshotResponseSchema, "Snapshot histórico"),
      ...remoteErrors,
    },
  }));
  registry.registerPath(defineRoute({
    method: "get",
    path: "/api/local-projects/{projectId}/heartbeat",
    tags,
    summary: "Consultar el heartbeat de una instalación local",
    access,
    request: { params: project },
    errors: [404],
    responses: {
      200: json(LocalHeartbeatResponseSchema, "Estado en vivo o último snapshot con liveError"),
      409: json(LocalHeartbeatConflictSchema, "Sin URL local ni snapshot disponible"),
      503: json(LocalHeartbeatUnavailableSchema, "Sin conexión local ni snapshot disponible"),
    },
  }));
  registry.registerPath(defineRoute({
    method: "patch",
    path: "/api/local-projects/{projectId}/modules/{moduleId}/device-binding/approve",
    tags,
    summary: "Aprobar la vinculación de un dispositivo local",
    access: { ...access, level: "full" as const },
    request: { params: moduleParams, ...jsonBody(bindingInput) },
    responses: {
      200: json(LocalDeviceBindingResponseSchema("approve"), "Vinculación aprobada"),
      ...remoteErrors,
    },
  }));
  registry.registerPath(defineRoute({
    method: "patch",
    path: "/api/local-projects/{projectId}/modules/{moduleId}/device-binding/reject",
    tags,
    summary: "Rechazar la vinculación de un dispositivo local",
    access: { ...access, level: "full" as const },
    request: { params: moduleParams, ...jsonBody(bindingInput) },
    responses: {
      200: json(LocalDeviceBindingResponseSchema("reject"), "Vinculación rechazada"),
      ...remoteErrors,
    },
  }));
};
