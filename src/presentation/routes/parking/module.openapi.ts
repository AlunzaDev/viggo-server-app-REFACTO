import type { ApiDocs } from "../../openapi/document";
import { ACCESS, defineRoute, idParams, jsonBody, jsonResponse as json } from "../../openapi/common";
import { ListPageQuerySchema, listResponse } from "../../openapi/payment-schemas";
import { z } from "../../openapi/zod";
import { CreateModuleInputSchema } from "../../../domain/dtos/parking/create-module.dto";
import { UpdateModuleInputSchema } from "../../../domain/dtos/parking/update-module.dto";
import { ModuleSubmoduleInputSchema, UpdateModuleSubmoduleInputSchema } from "../../../domain/dtos/parking/module-submodule.dto";
import { ModuleListQueryInputSchema } from "../../../domain/dtos/parking/module-list-query.dto";
import { MODULE_TYPES } from "../../../domain/entities/parking/module-type.entity";
import { MODULE_SUBMODULE_TYPES } from "../../../domain/entities/parking/module.entity";
import { MODULE_TYPE_CAPABILITIES } from "../../../domain/entities/parking/module-type-capabilities.entity";
import { REMOTE_SUPPORT_PROVIDERS } from "../../../domain/entities/parking/remote-support.entity";

const tags = ["Módulos"];
const access = { ...ACCESS.admin, modules: [["modules"]] };
const writeAccess = { ...access, roles: ["ADMIN_ROLE", "SUPER_ROLE"] };
const superAccess = { ...access, roles: ["SUPER_ROLE"] };
const params = idParams("id");
const submoduleParams = idParams("id", "submoduloId");
const text = z.string().optional();
const date = z.string().meta({ format: "date-time" });
const deviceFields = {
  identificador: text,
  ip: text,
  mac: text,
  ubicacion: text,
  coordinates: z.array(z.number()).length(2).optional(),
  descripcion: text,
};
export const SubmoduleResponseSchema = z.strictObject({
  ...deviceFields,
  submoduloId: z.string(),
  nombre: z.string(),
  tipo: z.enum(MODULE_SUBMODULE_TYPES),
  estado: z.boolean(),
  updatedAt: z.number().int().optional(),
}).meta({ id: "ParkingSubmoduleResponse" });

const fingerprintFields = { cpuSerial: text, machineId: text, primaryMac: text };
const binding = z.strictObject({
  ...fingerprintFields,
  fingerprint: z.string(),
  boundAt: date,
  lastSeenAt: date,
});
const bindingRequest = z.strictObject({
  ...fingerprintFields,
  fingerprint: z.string(),
  ipAddress: text,
  locationLabel: text,
  status: z.enum(["PENDING", "APPROVED", "REJECTED"]),
  requestedAt: date,
  resolvedAt: date.optional(),
  notes: text,
});
const runtimeSnapshot = z.strictObject({
  fingerprint: text,
  socketId: text,
  ipAddress: text,
  locationLabel: text,
  connectionStatus: text,
  heartbeatStatus: text,
  isConnected: z.boolean(),
  isAuthorized: z.boolean(),
  connectedAt: date.optional(),
  lastHeartbeatAt: date.optional(),
  lastDisconnectAt: date.optional(),
  message: text,
  sourceInstallationId: text,
  syncedAt: date.optional(),
});
const remoteSupport = z.strictObject({
  provider: z.enum(REMOTE_SUPPORT_PROVIDERS),
  enabled: z.boolean(),
  deviceName: text,
  deviceId: text,
  groupId: text,
  baseUrl: text,
  supportUrl: text,
  desktopUrl: text,
  terminalUrl: text,
  linkedAt: date.optional(),
  updatedAt: date.optional(),
});

function literalSchema(value: unknown): z.ZodType {
  if (value === null) return z.null();
  if (typeof value === "boolean" || typeof value === "string" || typeof value === "number") return z.literal(value);
  if (Array.isArray(value)) {
    const items = value.map(literalSchema);
    if (!items.length) return z.array(z.string()).length(0);
    return z.array(items.length === 1 ? items[0] : z.union(items)).length(items.length);
  }
  if (typeof value === "object") {
    return z.strictObject(Object.fromEntries(Object.entries(value).map(([key, item]) => [key, literalSchema(item)])));
  }
  throw new Error("Capacidad de módulo no serializable");
}
const capabilityVariants = MODULE_TYPES.map((type) => literalSchema(MODULE_TYPE_CAPABILITIES[type]));
export const ModuleCapabilitiesResponseSchema = z.union(capabilityVariants).meta({ id: "ParkingModuleCapabilities" });
export const ModuleResponseSchema = z.strictObject({
  ...deviceFields,
  id: z.string(),
  nombre: z.string(),
  proyecto: z.string(),
  tipo: z.enum(MODULE_TYPES),
  capabilities: ModuleCapabilitiesResponseSchema,
  estado: z.boolean(),
  identificador: z.string(),
  deviceBinding: binding.nullable(),
  deviceBindingRequests: z.array(bindingRequest),
  deviceRuntimeSnapshot: runtimeSnapshot.nullable(),
  remoteSupport: remoteSupport.nullable(),
  submodulos: z.array(SubmoduleResponseSchema),
  updatedAt: z.number().int().optional(),
}).meta({ id: "ParkingModuleResponse" });
const moduleResponse = z.strictObject({ modulo: ModuleResponseSchema });
export const ModuleListResponseSchema = listResponse(ModuleResponseSchema).meta({ id: "ParkingModuleListResponse" });
const submoduleResponse = z.strictObject({ submodulo: SubmoduleResponseSchema });
const submodulesResponse = listResponse(SubmoduleResponseSchema);
const statusInput = z.object({ estado: z.boolean() }).meta({ id: "ParkingModuleStatusInput" });

export const moduleDocs: ApiDocs = (registry) => {
  registry.registerPath(defineRoute({
    method: "get",
    path: "/api/modulos",
    tags,
    summary: "Listar módulos",
    access,
    request: { query: ModuleListQueryInputSchema },
    errors: [404],
    responses: { 200: json(ModuleListResponseSchema, "Lista o página de módulos") },
  }));
  registry.registerPath(defineRoute({
    method: "get",
    path: "/api/modulos/proyecto/{proyectoId}",
    tags,
    summary: "Listar módulos del proyecto",
    access,
    request: { params: idParams("proyectoId"), query: ListPageQuerySchema },
    errors: [404],
    responses: { 200: json(ModuleListResponseSchema, "Módulos del proyecto") },
  }));
  registry.registerPath(defineRoute({
    method: "get",
    path: "/api/modulos/identificador/{identificador}",
    tags,
    summary: "Consultar módulo por identificador",
    access,
    request: { params: idParams("identificador") },
    errors: [404],
    responses: { 200: json(moduleResponse, "Módulo") },
  }));
  registry.registerPath(defineRoute({
    method: "get",
    path: "/api/modulos/{id}/submodulos",
    tags,
    summary: "Listar submódulos",
    access,
    request: { params, query: ListPageQuerySchema },
    errors: [404],
    responses: { 200: json(submodulesResponse, "Submódulos") },
  }));
  registry.registerPath(defineRoute({
    method: "get",
    path: "/api/modulos/{id}",
    tags,
    summary: "Consultar módulo",
    access,
    request: { params },
    errors: [404],
    responses: { 200: json(moduleResponse, "Módulo") },
  }));
  registry.registerPath(defineRoute({
    method: "post",
    path: "/api/modulos",
    tags,
    summary: "Crear módulo",
    access: writeAccess,
    request: jsonBody(CreateModuleInputSchema),
    errors: [409],
    responses: { 201: json(moduleResponse, "Módulo creado") },
  }));
  registry.registerPath(defineRoute({
    method: "post",
    path: "/api/modulos/{id}/submodulos",
    tags,
    summary: "Crear submódulo",
    access: writeAccess,
    request: { params, ...jsonBody(ModuleSubmoduleInputSchema) },
    errors: [404],
    responses: { 201: json(submoduleResponse, "Submódulo creado") },
  }));
  registry.registerPath(defineRoute({
    method: "patch",
    path: "/api/modulos/{id}/status",
    tags,
    summary: "Cambiar estado del módulo",
    access: { ...writeAccess, level: "full" as const },
    request: { params, ...jsonBody(statusInput) },
    errors: [404],
    responses: { 200: json(moduleResponse, "Módulo actualizado") },
  }));
  registry.registerPath(defineRoute({
    method: "patch",
    path: "/api/modulos/{id}/submodulos/{submoduloId}",
    tags,
    summary: "Actualizar submódulo",
    access: writeAccess,
    request: { params: submoduleParams, ...jsonBody(UpdateModuleSubmoduleInputSchema) },
    errors: [404, 409],
    responses: { 200: json(submoduleResponse, "Submódulo actualizado") },
  }));
  registry.registerPath(defineRoute({
    method: "patch",
    path: "/api/modulos/{id}",
    tags,
    summary: "Actualizar módulo",
    access: writeAccess,
    request: { params, ...jsonBody(UpdateModuleInputSchema) },
    errors: [404, 409],
    responses: { 200: json(moduleResponse, "Módulo actualizado") },
  }));
  registry.registerPath(defineRoute({
    method: "delete",
    path: "/api/modulos/{id}/submodulos/{submoduloId}",
    tags,
    summary: "Eliminar submódulo",
    access: superAccess,
    request: { params: submoduleParams },
    errors: [404],
    responses: { 200: json(moduleResponse, "Módulo sin el submódulo eliminado") },
  }));
  registry.registerPath(defineRoute({
    method: "delete",
    path: "/api/modulos/{id}",
    tags,
    summary: "Eliminar módulo",
    access: superAccess,
    request: { params },
    errors: [404, 409],
    responses: { 200: json(moduleResponse, "Módulo eliminado") },
  }));
};
