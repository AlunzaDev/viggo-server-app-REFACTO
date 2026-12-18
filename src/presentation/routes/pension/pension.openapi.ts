import type { ApiDocs } from "../../openapi/document";
import { ACCESS, defineRoute, idParams, jsonBody, jsonResponse as json } from "../../openapi/common";
import { z } from "../../openapi/zod";
import { CreatePensionInputSchema } from "../../../domain/dtos/pension/create-pension.dto";
import { UpdatePensionInputSchema } from "../../../domain/dtos/pension/update-pension.dto";
import { CreatePensionPassInputSchema } from "../../../domain/dtos/pension/create-pension-pass.dto";
import { UpdatePensionPassInputSchema } from "../../../domain/dtos/pension/update-pension-pass.dto";
import {
  IdempotencyHeadersSchema,
  PaginationQuerySchema,
  PensionResponseSchema,
  PensionResponse,
  PensionPassResponse,
  PensionPassResponseSchema,
  ListPageQuerySchema,
  listResponse,
} from "../../openapi/payment-schemas";

const tags = ["Pensiones y pases"];
const pensionAccess = { ...ACCESS.admin, modules: [["pensions"]] };
const passAccess = { ...ACCESS.admin, modules: [["pensionPasses"]] };
const adminRoles = ["ADMIN_ROLE", "SUPER_ROLE"];
const superRole = ["SUPER_ROLE"];
const pensionAdmin = { ...pensionAccess, roles: adminRoles };
const passAdmin = { ...passAccess, roles: adminRoles };
const id = idParams("id");
const statusBody = z.object({ estado: z.boolean() });
const cancelBody = z.object({ reason: z.string().optional() });
const contractMonths = z.number().int().min(1).max(24).optional();
export const PrecontractInputSchema = z.object({ pensionId: z.string().min(1), contractMonths }).meta({ id: "PrecontractInput" });
export const RenewPassInputSchema = z.object({ paymentIntentId: z.string().min(1), contractMonths }).meta({ id: "RenewPassInput" });
export const ContractPassInputSchema = z.object({ paymentIntentId: z.string().min(1) }).meta({ id: "ContractPassInput" });
const pensionQuery = PaginationQuerySchema.extend({
  estado: z.enum(["true", "1", "yes", "on", "false", "0", "no", "off"]).optional(),
  proyecto: z.string().optional(), search: z.string().optional(),
});

export const pensionDocs: ApiDocs = (registry) => {
  registry.registerPath(defineRoute({
    method: "post",
    path: "/api/pensiones",
    tags: tags,
    summary: "Crear pensión",
    access: pensionAdmin,
    description: "La validez debe contener los siete días sin repetir, con horas y minutos válidos.",
    request: jsonBody(CreatePensionInputSchema),
    errors: [409],
    responses: { 201: json(PensionResponse, "Respuesta correcta") },
  }));
  registry.registerPath(defineRoute({
    method: "get",
    path: "/api/pensiones",
    tags: tags,
    summary: "Listar pensiones",
    access: pensionAccess,
    description: "Sin page ni limit se devuelve la lista completa; con ellos, una página. total cuenta todo lo que cumple el filtro. Quien no es SUPER_ROLE solo ve las pensiones de sus proyectos asignados.",
    request: { query: pensionQuery },
    errors: [400],
    responses: { 200: json(listResponse(PensionResponseSchema), "Respuesta correcta") },
  }));
  registry.registerPath(defineRoute({
    method: "get",
    path: "/api/pensiones/proyecto/{proyectoId}",
    tags: tags,
    summary: "Consultar pensiones por proyecto",
    access: pensionAccess,
    request: { params: idParams("proyectoId"), query: ListPageQuerySchema },
    errors: [404],
    responses: { 200: json(listResponse(PensionResponseSchema), "Respuesta correcta") },
  }));
  registry.registerPath(defineRoute({
    method: "get",
    path: "/api/pensiones/{id}",
    tags: tags,
    summary: "Consultar pensión",
    access: pensionAccess,
    request: { params: id },
    errors: [404],
    responses: { 200: json(PensionResponse, "Respuesta correcta") },
  }));
  registry.registerPath(defineRoute({
    method: "patch",
    path: "/api/pensiones/{id}/status",
    tags: tags,
    summary: "Actualizar estado",
    access: { ...pensionAdmin, level: "full" as const },
    request: { params: id, ...jsonBody(statusBody) },
    errors: [404, 409],
    responses: { 200: json(PensionResponse, "Respuesta correcta") },
  }));
  registry.registerPath(defineRoute({
    method: "patch",
    path: "/api/pensiones/{id}",
    tags: tags,
    summary: "Actualizar pensión",
    access: pensionAdmin,
    description: "La validez debe contener los siete días sin repetir, con horas y minutos válidos.",
    request: { params: id, ...jsonBody(UpdatePensionInputSchema) },
    errors: [404, 409],
    responses: { 200: json(PensionResponse, "Respuesta correcta") },
  }));
  registry.registerPath(defineRoute({
    method: "patch",
    path: "/api/pensiones/{id}/cancel",
    tags: tags,
    summary: "Cancelar pensión",
    access: { ...pensionAccess, roles: superRole, level: "full" as const },
    request: { params: id, ...jsonBody(cancelBody) },
    errors: [404, 409],
    responses: { 200: json(PensionResponse, "Respuesta correcta") },
  }));
  registry.registerPath(defineRoute({
    method: "get",
    path: "/api/pension-pass",
    tags: tags,
    summary: "Listar pases",
    access: passAccess,
    request: { query: ListPageQuerySchema },
    errors: [400],
    responses: { 200: json(listResponse(PensionPassResponseSchema), "Respuesta correcta") },
  }));
  registry.registerPath(defineRoute({
    method: "get",
    path: "/api/pension-pass/me",
    tags: tags,
    summary: "Consultar mis pases",
    access: passAccess,
    request: { query: ListPageQuerySchema },
    responses: { 200: json(listResponse(PensionPassResponseSchema), "Respuesta correcta") },
  }));
  registry.registerPath(defineRoute({
    method: "get",
    path: "/api/pension-pass/pension/{pensionId}",
    tags: tags,
    summary: "Consultar pases por pensión",
    access: passAccess,
    request: { params: idParams("pensionId"), query: ListPageQuerySchema },
    errors: [404],
    responses: { 200: json(listResponse(PensionPassResponseSchema), "Respuesta correcta") },
  }));
  registry.registerPath(defineRoute({
    method: "get",
    path: "/api/pension-pass/usuario/{usuarioId}",
    tags: tags,
    summary: "Consultar pases por usuario",
    access: passAdmin,
    request: { params: idParams("usuarioId"), query: ListPageQuerySchema },
    errors: [404],
    responses: { 200: json(listResponse(PensionPassResponseSchema), "Respuesta correcta") },
  }));
  registry.registerPath(defineRoute({
    method: "post",
    path: "/api/pension-pass/precontract",
    tags: tags,
    summary: "Precontratar pase",
    access: passAccess,
    request: { headers: IdempotencyHeadersSchema, ...jsonBody(PrecontractInputSchema) },
    errors: [404, 409],
    responses: { 200: json(PensionPassResponse, "Respuesta correcta") },
  }));
  registry.registerPath(defineRoute({
    method: "patch",
    path: "/api/pension-pass/{id}/renew",
    tags: tags,
    summary: "Renovar pase",
    access: passAccess,
    description: "Se requiere una clave de idempotencia válida; el cobro debe corresponder al pase y a la operación.",
    request: { params: id, headers: IdempotencyHeadersSchema, ...jsonBody(RenewPassInputSchema) },
    errors: [404, 409],
    responses: { 200: json(PensionPassResponse, "Respuesta correcta") },
  }));
  registry.registerPath(defineRoute({
    method: "patch",
    path: "/api/pension-pass/{id}/contract",
    tags: tags,
    summary: "Contratar pase",
    access: passAccess,
    description: "Se requiere una clave de idempotencia válida; el cobro debe corresponder al pase y a la operación.",
    request: { params: id, headers: IdempotencyHeadersSchema, ...jsonBody(ContractPassInputSchema) },
    errors: [404, 409],
    responses: { 200: json(PensionPassResponse, "Respuesta correcta") },
  }));
  registry.registerPath(defineRoute({
    method: "get",
    path: "/api/pension-pass/{id}",
    tags: tags,
    summary: "Consultar pase",
    access: passAccess,
    request: { params: id },
    errors: [404],
    responses: { 200: json(PensionPassResponse, "Respuesta correcta") },
  }));
  registry.registerPath(defineRoute({
    method: "post",
    path: "/api/pension-pass",
    tags: tags,
    summary: "Crear pase",
    access: passAdmin,
    request: jsonBody(CreatePensionPassInputSchema),
    errors: [409],
    responses: { 201: json(PensionPassResponse, "Respuesta correcta") },
  }));
  registry.registerPath(defineRoute({
    method: "patch",
    path: "/api/pension-pass/{id}/status",
    tags: tags,
    summary: "Actualizar estado del pase",
    access: { ...passAdmin, level: "full" as const },
    request: { params: id, ...jsonBody(statusBody) },
    errors: [404, 409],
    responses: { 200: json(PensionPassResponse, "Respuesta correcta") },
  }));
  registry.registerPath(defineRoute({
    method: "patch",
    path: "/api/pension-pass/{id}",
    tags: tags,
    summary: "Actualizar pase",
    access: passAdmin,
    request: { params: id, ...jsonBody(UpdatePensionPassInputSchema) },
    errors: [404, 409],
    responses: { 200: json(PensionPassResponse, "Respuesta correcta") },
  }));
  registry.registerPath(defineRoute({
    method: "patch",
    path: "/api/pension-pass/{id}/cancel",
    tags: tags,
    summary: "Cancelar pase",
    access: { ...passAccess, roles: superRole, level: "full" as const },
    request: { params: id, ...jsonBody(cancelBody) },
    errors: [404, 409],
    responses: { 200: json(PensionPassResponse, "Respuesta correcta") },
  }));
};
