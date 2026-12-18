import type { ApiDocs } from "../../openapi/document";
import { ACCESS, defineRoute, idParams, jsonBody, jsonResponse as json, multipartBody } from "../../openapi/common";
import { ProjectResponseSchema, listResponse } from "../../openapi/payment-schemas";
import { z } from "../../openapi/zod";
import { CreateProjectInputSchema, CreateProjectMultipartSchema } from "../../../domain/dtos/parking/create-project.dto";
import { UpdateProjectInputSchema, UpdateProjectMultipartSchema } from "../../../domain/dtos/parking/update-project.dto";
import { ProjectListQueryInputSchema } from "../../../domain/dtos/parking/project-list-query.dto";

const tags = ["Proyectos"];
const access = { ...ACCESS.admin, modules: [["projects"]] };
const writeAccess = { ...access, roles: ["ADMIN_ROLE", "SUPER_ROLE"] };
const superAccess = { ...access, roles: ["SUPER_ROLE"] };
const fullWriteAccess = { ...writeAccess, level: "full" as const };
const params = idParams("id");
const projectResponse = z.strictObject({ proyecto: ProjectResponseSchema });
export const ProjectLinkTokenResponseSchema = z.strictObject({
  proyecto: ProjectResponseSchema,
  installationLinkToken: z.string(),
}).meta({ id: "ProjectLinkTokenResponse" });
export const ProjectListResponseSchema = listResponse(ProjectResponseSchema).meta({ id: "ProjectListResponse" });
const parkingRate = z.strictObject({
  version: z.number(),
  toleranceMinutes: z.number(),
  firstBlockMinutes: z.number(),
  firstBlockPrice: z.number(),
  fractionMinutes: z.number(),
  fractionPrice: z.number(),
  dailyMax: z.number().nullable(),
  createdBy: z.string(),
  savedAt: z.number(),
  installationId: z.string(),
}).meta({ id: "ParkingRateCopy" });
export const ProjectRateResponseSchema = z.strictObject({
  tarifa: parkingRate.nullable(),
  historial: z.array(parkingRate),
}).meta({ id: "ProjectRateResponse" });

export const projectDocs: ApiDocs = (registry) => {
  registry.registerPath(defineRoute({
    method: "post",
    path: "/api/proyectos",
    tags,
    summary: "Crear proyecto",
    description: "Devuelve el proyecto y su token de vinculación. Admite JSON y multipart; si se adjunta image prevalece sobre img. El código del proyecto es el primero libre de 0001 a 9999 (se reutilizan los de proyectos eliminados); si no queda ninguno responde 409 PROJECT_CODE_EXHAUSTED.",
    access: writeAccess,
    request: multipartBody(CreateProjectInputSchema, CreateProjectMultipartSchema),
    errors: [409],
    responses: { 201: json(ProjectLinkTokenResponseSchema, "Proyecto creado") },
  }));
  registry.registerPath(defineRoute({
    method: "get",
    path: "/api/proyectos",
    tags,
    summary: "Listar proyectos accesibles",
    description: "Sin page ni limit devuelve todos los proyectos; con cualquiera de los dos, una página. total cuenta todo lo que cumple el filtro.",
    access,
    request: { query: ProjectListQueryInputSchema },
    responses: { 200: json(ProjectListResponseSchema, "Proyectos") },
  }));
  registry.registerPath(defineRoute({
    method: "get",
    path: "/api/proyectos/{id}",
    tags,
    summary: "Consultar proyecto",
    access,
    request: { params },
    errors: [404],
    responses: { 200: json(projectResponse, "Proyecto") },
  }));
  registry.registerPath(defineRoute({
    method: "get",
    path: "/api/proyectos/{id}/tarifa",
    tags,
    summary: "Consultar tarifa vigente y versiones anteriores",
    description: "Copia de solo lectura de OPERATIVO. Sin tarifa registrada devuelve null y un historial vacío.",
    access,
    request: { params },
    errors: [404],
    responses: { 200: json(ProjectRateResponseSchema, "Tarifa e historial") },
  }));
  registry.registerPath(defineRoute({
    method: "get",
    path: "/api/proyectos/{id}/installation-link-token",
    tags,
    summary: "Consultar token de vinculación",
    description: "Devuelve 409 con código INSTALLATION_TOKEN_NOT_VISIBLE si solo se conserva el hash del token anterior; se puede regenerar con POST.",
    access: fullWriteAccess,
    request: { params },
    errors: [404, 409],
    responses: { 200: json(ProjectLinkTokenResponseSchema, "Token de vinculación") },
  }));
  registry.registerPath(defineRoute({
    method: "post",
    path: "/api/proyectos/{id}/installation-link-token",
    tags,
    summary: "Regenerar token de vinculación",
    access: fullWriteAccess,
    request: { params },
    errors: [404],
    responses: { 200: json(ProjectLinkTokenResponseSchema, "Token regenerado") },
  }));
  registry.registerPath(defineRoute({
    method: "patch",
    path: "/api/proyectos/{id}/status",
    tags,
    summary: "Actualizar estado del proyecto",
    access: fullWriteAccess,
    request: { params, ...jsonBody(z.object({ estado: z.boolean() })) },
    errors: [404],
    responses: { 200: json(projectResponse, "Estado actualizado") },
  }));
  registry.registerPath(defineRoute({
    method: "patch",
    path: "/api/proyectos/{id}",
    tags,
    summary: "Actualizar proyecto",
    description: "clearImage permite retirar la imagen si no se adjunta otra. Una capacidad vacía o null elimina el valor registrado.",
    access: writeAccess,
    request: { params, ...multipartBody(UpdateProjectInputSchema, UpdateProjectMultipartSchema) },
    errors: [404, 409],
    responses: { 200: json(projectResponse, "Proyecto actualizado") },
  }));
  registry.registerPath(defineRoute({
    method: "delete",
    path: "/api/proyectos/{id}",
    tags,
    summary: "Eliminar proyecto",
    description: "No se puede eliminar un proyecto con registros asociados.",
    access: superAccess,
    request: { params },
    errors: [404, 409],
    responses: { 200: json(projectResponse, "Proyecto eliminado") },
  }));
};
