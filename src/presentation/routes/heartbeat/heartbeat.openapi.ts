import type { ApiDocs } from "../../openapi/document";
import { ACCESS, defineRoute, jsonResponse as json } from "../../openapi/common";
import { ConnectionHistoryQueryInputSchema } from "../../../domain/dtos/heartbeat/connection-history-query.dto";
import {
  ConnectionDowntimeResponseSchema,
  ConnectionHistoryResponseSchema,
  HeartbeatOverviewSchema,
} from "../../openapi/installation-schemas";

const tags = ["Heartbeat"];
const access = { ...ACCESS.admin, modules: [["installations", "projects"]] };
const query = ConnectionHistoryQueryInputSchema;

export const heartbeatDocs: ApiDocs = (registry) => {
  registry.registerPath(defineRoute({
    method: "get",
    path: "/api/heartbeat",
    tags,
    summary: "Consultar el estado de conexión de los proyectos visibles",
    access,
    responses: { 200: json(HeartbeatOverviewSchema, "Estado de instalaciones y módulos") },
  }));
  registry.registerPath(defineRoute({
    method: "get",
    path: "/api/heartbeat/historial",
    tags,
    summary: "Consultar los cambios de estado de conexión",
    access,
    description: "Periodo de hasta 92 días; por defecto los últimos siete. Orden descendente por fecha.",
    request: { query },
    responses: { 200: json(ConnectionHistoryResponseSchema, "Historial paginado") },
  }));
  registry.registerPath(defineRoute({
    method: "get",
    path: "/api/heartbeat/historial/resumen",
    tags,
    summary: "Consultar caídas y minutos sin conexión",
    access,
    description: "Tiempo sin conexión por instalación o módulo, limitado al periodo y a la hora actual.",
    request: { query },
    responses: { 200: json(ConnectionDowntimeResponseSchema, "Resumen de desconexiones") },
  }));
};
