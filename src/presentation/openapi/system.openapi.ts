import type { ApiDocs } from "./document";
import { ACCESS, defineRoute, jsonResponse, htmlResponse } from "./common";
import { z } from "./zod";

export const systemDocs: ApiDocs = (registry) => {
  registry.registerPath(
    defineRoute({
      method: "get",
      path: "/api/ping",
      tags: ["Sistema"],
      summary: "Comprobar disponibilidad",
      access: ACCESS.public,
      responses: {
        200: jsonResponse(
          z.strictObject({
            service: z.literal("viggo-administrativo"),
            status: z.literal("ok"),
            message: z.literal("pong"),
          }),
          "Servicio disponible",
        ),
      },
    }),
  );
  registry.registerPath(
    defineRoute({
      method: "get",
      path: "/api/docs",
      tags: ["Sistema"],
      summary: "Referencia interactiva",
      access: ACCESS.public,
      responses: { 200: htmlResponse("Documentación Scalar") },
    }),
  );
  registry.registerPath(
    defineRoute({
      method: "get",
      path: "/api/openapi.json",
      tags: ["Sistema"],
      summary: "Documento OpenAPI",
      access: ACCESS.public,
      responses: {
        200: jsonResponse(
          z
            .object({
              openapi: z.literal("3.1.0"),
              info: z
                .object({ title: z.string(), version: z.string() })
                .passthrough(),
              paths: z.record(z.string(), z.unknown()),
              components: z.record(z.string(), z.unknown()).optional(),
            })
            .passthrough(),
          "Documento OpenAPI 3.1",
        ),
      },
    }),
  );
};
