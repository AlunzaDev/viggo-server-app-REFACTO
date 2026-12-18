import type { ApiDocs } from "../../openapi/document";
import {
  ACCESS,
  defineRoute,
  idParams,
  jsonBody,
  jsonResponse as json,
} from "../../openapi/common";
import { z } from "../../openapi/zod";

const tags = ["Avisos push"];
const access = { ...ACCESS.admin, modules: [["installations", "projects"]], level: "view" as const };
const config = z.strictObject({ enabled: z.boolean(), publicKey: z.string() });
const subscription = z.object({
  endpoint: z.string(),
  keys: z.object({ p256dh: z.string(), auth: z.string() }),
});

export const pushDocs: ApiDocs = (registry) => {
  registry.registerPath(
    defineRoute({
      method: "get",
      path: "/api/push/config",
      tags,
      summary: "Consultar configuración push",
      access,
      responses: { 200: json(config, "Configuración push") },
    }),
  );
  registry.registerPath(
    defineRoute({
      method: "post",
      path: "/api/push/suscripciones",
      tags,
      summary: "Registrar una suscripción push",
      access,
      request: jsonBody(subscription),
      errors: [503],
      responses: {
        201: json(
          z.strictObject({ subscribed: z.literal(true) }),
          "Suscripción registrada",
        ),
      },
    }),
  );
  registry.registerPath(
    defineRoute({
      method: "delete",
      path: "/api/push/suscripciones",
      tags,
      summary: "Eliminar una suscripción push",
      access,
      request: jsonBody(z.object({ endpoint: z.string() })),
      responses: {
        200: json(
          z.strictObject({ removed: z.boolean() }),
          "Suscripción eliminada",
        ),
      },
    }),
  );
  registry.registerPath(
    defineRoute({
      method: "get",
      path: "/api/push/preferencias",
      tags,
      summary: "Consultar preferencias push",
      access,
      responses: {
        200: json(
          config.extend({
            navegadores: z.number(),
            proyectos: z.array(
              z.strictObject({
                proyectoId: z.string(),
                nombre: z.string(),
                activo: z.boolean(),
              }),
            ),
          }),
          "Preferencias push",
        ),
      },
    }),
  );
  registry.registerPath(
    defineRoute({
      method: "put",
      path: "/api/push/preferencias/{proyectoId}",
      tags,
      summary: "Cambiar una preferencia push",
      access,
      request: {
        params: idParams("proyectoId"),
        ...jsonBody(z.object({ activo: z.boolean() })),
      },
      responses: {
        200: json(
          z.strictObject({ proyectoId: z.string(), activo: z.boolean() }),
          "Preferencia actualizada",
        ),
      },
    }),
  );
};
