import { RELEASE_PLATFORMS } from "@alunzadev/viggo-contracts";
import type { ApiDocs } from "../../openapi/document";
import { ACCESS, defineRoute, idParams, jsonBody, jsonResponse as json } from "../../openapi/common";
import { z } from "../../openapi/zod";
import {
  AccessUserEmailParamsInputSchema,
  AccessUserPhoneParamsInputSchema,
  AccessUserLookupInputSchema,
  HeartbeatSnapshotInputSchema,
  InstallationLinkRequestInputSchema,
  SyncEventInputSchema,
} from "../../../domain/dtos/sync/sync.dto";
import {
  SyncAccessSnapshotSchema,
  SyncAccessUserSchema,
  SyncCommandCompletionInputSchema,
  SyncCommandResponseSchema,
  SyncConfigurationSchema,
  SyncDesiredReleasesSchema,
  SyncDuplicateEventSchema,
  SyncHeartbeatReceiptSchema,
  SyncInstallationRecordSchema,
  SyncLinkConflictSchema,
  SyncLinkProjectSchema,
  SyncLinkStatusSchema,
  SyncNewEventSchema,
  SyncProjectMismatchSchema,
} from "../../openapi/sync-schemas";

const tags = ["Sincronización de OPERATIVO"];
const installation = ACCESS.installation;
const link = ACCESS.linkToken;
const mismatch = json(SyncProjectMismatchSchema, "El proyecto no pertenece a esta instalación");
const requestResponse = z.strictObject({ request: SyncInstallationRecordSchema });
const statusResponse = z.strictObject({
  service: z.literal("viggo-administrativo-sync"),
  installationId: z.string(),
  status: z.literal("ok"),
  serverTime: z.number(),
});
const rotationHeader = {
  "X-Viggo-Sync-Token-Rotation": {
    description: "Presente cuando el administrador solicitó rotar el token.",
    schema: { type: "string" as const, enum: ["required"] },
  },
};
const installationResponse = (schema: z.ZodType, description: string) => ({
  ...json(schema, description), headers: rotationHeader,
});
const completionBody = {
  body: { required: false, content: { "application/json": { schema: SyncCommandCompletionInputSchema } } },
};

export const syncDocs: ApiDocs = (registry) => {
  registry.registerPath(defineRoute({
    method: "post",
    path: "/api/sync/installation-link/preview",
    tags,
    summary: "Consultar el proyecto del token de vinculación",
    access: link,
    errors: [429],
    responses: { 200: json(z.strictObject({ proyecto: SyncLinkProjectSchema }), "Proyecto de la vinculación") },
  }));
  registry.registerPath(defineRoute({
    method: "post",
    path: "/api/sync/installation-requests",
    tags,
    summary: "Solicitar la vinculación de una instalación",
    access: link,
    request: jsonBody(InstallationLinkRequestInputSchema),
    errors: [404, 429],
    responses: {
      202: json(requestResponse, "Solicitud registrada"),
      409: json(SyncLinkConflictSchema, "Instalación aprobada para otro proyecto"),
    },
  }));
  registry.registerPath(defineRoute({
    method: "get",
    path: "/api/sync/installation-request/status",
    tags,
    summary: "Consultar la solicitud y obtener el token si fue aprobada",
    access: link,
    errors: [429],
    responses: { 200: json(SyncLinkStatusSchema, "Estado de vinculación") },
  }));
  registry.registerPath(defineRoute({
    method: "get",
    path: "/api/sync/status",
    tags,
    summary: "Consultar el estado de sincronización",
    access: installation,
    responses: { 200: installationResponse(statusResponse, "Servicio disponible") },
  }));
  registry.registerPath(defineRoute({
    method: "post",
    path: "/api/sync/sync-token/rotate",
    tags,
    summary: "Rotar el token de sincronización",
    access: installation,
    responses: { 200: installationResponse(z.strictObject({ syncToken: z.string() }), "Nuevo token") },
  }));
  registry.registerPath(defineRoute({
    method: "get",
    path: "/api/sync/mobile-commands/next",
    tags,
    summary: "Reclamar el siguiente comando móvil",
    access: installation,
    responses: {
      200: installationResponse(SyncCommandResponseSchema, "Comando reclamado"),
      204: { description: "No hay comandos pendientes", headers: rotationHeader },
    },
  }));
  registry.registerPath(defineRoute({
    method: "post",
    path: "/api/sync/mobile-commands/{operationId}/complete",
    tags,
    summary: "Informar el resultado de un comando móvil",
    access: installation,
    request: { params: idParams("operationId"), ...completionBody },
    errors: [404],
    responses: { 200: installationResponse(SyncCommandResponseSchema, "Operación actualizada") },
  }));
  registry.registerPath(defineRoute({
    method: "get",
    path: "/api/sync/configuration/{proyectoId}",
    tags,
    summary: "Obtener la configuración del proyecto",
    access: installation,
    request: { params: idParams("proyectoId") },
    errors: [404],
    responses: { 200: installationResponse(SyncConfigurationSchema, "Configuración"), 403: mismatch },
  }));
  registry.registerPath(defineRoute({
    method: "get",
    path: "/api/sync/access-snapshot/{proyectoId}",
    tags,
    summary: "Obtener usuarios y perfiles para acceso offline",
    access: installation,
    request: { params: idParams("proyectoId") },
    errors: [404],
    responses: { 200: installationResponse(SyncAccessSnapshotSchema, "Datos de acceso"), 403: mismatch },
  }));
  registry.registerPath(defineRoute({
    method: "get",
    path: "/api/sync/access-user/by-correo/{correo}",
    tags,
    summary: "Consultar el acceso de un usuario por correo",
    access: installation,
    request: { params: AccessUserEmailParamsInputSchema, query: AccessUserLookupInputSchema },
    errors: [404],
    responses: { 200: installationResponse(SyncAccessUserSchema, "Acceso de usuario") },
  }));
  registry.registerPath(defineRoute({
    method: "get",
    path: "/api/sync/access-user/by-telefono/{telefono}",
    tags,
    summary: "Consultar el acceso de un usuario por teléfono",
    access: installation,
    request: { params: AccessUserPhoneParamsInputSchema, query: AccessUserLookupInputSchema },
    errors: [404],
    responses: { 200: installationResponse(SyncAccessUserSchema, "Acceso de usuario") },
  }));
  registry.registerPath(defineRoute({
    method: "post",
    path: "/api/sync/heartbeat-snapshot",
    tags,
    summary: "Recibir el snapshot de heartbeat de OPERATIVO",
    access: installation,
    request: jsonBody(HeartbeatSnapshotInputSchema),
    responses: { 202: installationResponse(SyncHeartbeatReceiptSchema, "Resultado de recepción"), 403: mismatch },
  }));
  registry.registerPath(defineRoute({
    method: "get",
    path: "/api/sync/releases",
    tags,
    summary: "Consultar las versiones de OPERATIVO y expendedoras",
    access: installation,
    request: { query: z.object({ plataforma: z.enum(RELEASE_PLATFORMS).optional() }) },
    responses: { 200: installationResponse(SyncDesiredReleasesSchema, "Versiones deseadas") },
  }));
  registry.registerPath(defineRoute({
    method: "post",
    path: "/api/sync/events",
    tags,
    summary: "Recibir un evento operativo",
    access: installation,
    request: jsonBody(SyncEventInputSchema),
    responses: {
      200: installationResponse(SyncDuplicateEventSchema, "Evento duplicado"),
      202: installationResponse(SyncNewEventSchema, "Evento aceptado"),
      403: mismatch,
    },
  }));
};
