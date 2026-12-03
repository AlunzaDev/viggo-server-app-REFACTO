import type { ApiDocs } from "../../openapi/document";
import {
  ACCESS,
  defineRoute,
  idParams,
  jsonResponse as json,
} from "../../openapi/common";
import { z } from "../../openapi/zod";
import { MOBILE_OPERATION_STATUSES } from "../../../domain/datasources/mobile/mobile-operation.datasource";
import { MobileOperationSchema } from "../../openapi/payment-schemas";

const tags = ["Operaciones móviles administrativas"];
const access = ACCESS.admin;

export const mobileOperationAdminDocs: ApiDocs = (registry) => {
  registry.registerPath(
    defineRoute({
      method: "get",
      path: "/api/mobile-operations",
      tags,
      summary: "Listar operaciones móviles",
      access,
      request: {
        query: z.object({
          page: z.coerce.number().int().min(1).optional(),
          limit: z.coerce.number().int().min(1).max(100).optional(),
          status: z.enum(MOBILE_OPERATION_STATUSES).optional(),
          type: z.string().optional(),
          proyectoId: z.string().optional(),
          installationId: z.string().optional(),
        }),
      },
      responses: {
        200: json(
          z.strictObject({
            total: z.number(),
            page: z.number(),
            limit: z.number(),
            totalPages: z.number(),
            operations: z.array(MobileOperationSchema),
          }),
          "Operaciones paginadas",
        ),
      },
    }),
  );
  registry.registerPath(
    defineRoute({
      method: "post",
      path: "/api/mobile-operations/{operationId}/reactivate",
      tags,
      summary: "Reactivar una operación móvil",
      access,
      request: { params: idParams("operationId") },
      errors: [404],
      responses: {
        200: json(
          z.strictObject({ operation: MobileOperationSchema }),
          "Operación reactivada",
        ),
      },
    }),
  );
};
