import type { ApiDocs } from "../../openapi/document";
import {
  ACCESS,
  defineRoute,
  idParams,
  jsonResponse as json,
} from "../../openapi/common";
import { z } from "../../openapi/zod";

const tags = ["Incidencias operativas"];
const access = ACCESS.admin;
const incident = z.strictObject({
  incidentKey: z.string(),
  type: z.string(),
  status: z.enum(["open", "resolved"]),
  severity: z.enum(["info", "warning", "critical"]),
  source: z.string(),
  projectId: z.string(),
  installationId: z.string(),
  operationId: z.string(),
  paymentId: z.string(),
  message: z.string(),
  metadata: z.record(z.string(), z.unknown()).optional(),
  openedAt: z.number(),
  lastSeenAt: z.number(),
  resolvedAt: z.number().optional(),
});
const query = z.object({
  page: z.coerce.number().int().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
  status: z.enum(["open", "resolved"]).optional(),
  severity: z.enum(["info", "warning", "critical"]).optional(),
  type: z.string().optional(),
  projectId: z.string().optional(),
  installationId: z.string().optional(),
});

export const incidentDocs: ApiDocs = (registry) => {
  registry.registerPath(
    defineRoute({
      method: "get",
      path: "/api/operational-incidents",
      tags,
      summary: "Listar incidencias operativas",
      access,
      request: { query },
      responses: {
        200: json(
          z.strictObject({
            total: z.number(),
            page: z.number(),
            limit: z.number(),
            totalPages: z.number(),
            incidents: z.array(incident),
          }),
          "Incidencias paginadas",
        ),
      },
    }),
  );
  registry.registerPath(
    defineRoute({
      method: "post",
      path: "/api/operational-incidents/{incidentKey}/resolve",
      tags,
      summary: "Resolver una incidencia",
      access,
      request: { params: idParams("incidentKey") },
      errors: [404],
      responses: {
        200: json(z.strictObject({ incident }), "Incidencia resuelta"),
      },
    }),
  );
};
