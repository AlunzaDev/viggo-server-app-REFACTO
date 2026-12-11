import type { ApiDocs } from "../../openapi/document";
import {
  ACCESS,
  defineRoute,
  idParams,
  jsonBody,
  jsonResponse as json,
} from "../../openapi/common";
import { z } from "../../openapi/zod";

const tags = ["Versiones"];
const access = { ...ACCESS.admin, roles: ["SUPER_ROLE"] };
const component = z.enum(["operativo", "expendedora"]);
const releasePackage = z.strictObject({
  id: z.string(),
  component,
  version: z.string(),
  platform: z.string(),
  image: z.string(),
  digest: z.string(),
  notas: z.string(),
  createdAt: z.number(),
});
const channel = z.strictObject({
  component,
  generalVersion: z.string().nullable(),
  pilotVersion: z.string().nullable(),
  pilotProjects: z.array(z.string()),
  updatedAt: z.number().nullable(),
});
const desired = z.strictObject({
  version: z.string(),
  canal: z.enum(["general", "pilot"]),
});
const versionStatus = z.strictObject({
  version: z.string().nullable(),
  plataforma: z.string().nullable(),
  deseada: desired.nullable(),
  actualizar: z.boolean(),
});

export const releasesDocs: ApiDocs = (registry) => {
  registry.registerPath(
    defineRoute({
      method: "get",
      path: "/api/releases",
      tags,
      summary: "Consultar catálogo de versiones",
      access,
      responses: {
        200: json(
          z.strictObject({
            total: z.number(),
            items: z.array(
              z.strictObject({
                component,
                canal: channel,
                versionAnterior: z.string().nullable(),
                paquetes: z.array(releasePackage),
              }),
            ),
          }),
          "Catálogo de versiones",
        ),
      },
    }),
  );
  registry.registerPath(
    defineRoute({
      method: "get",
      path: "/api/releases/estado",
      tags,
      summary: "Consultar versiones instaladas",
      access,
      responses: {
        200: json(
          z.strictObject({
            total: z.number(),
            items: z.array(
              z.strictObject({
                proyectoId: z.string(),
                proyectoNombre: z.string(),
                installationId: z.string(),
                reportadoEn: z.number().nullable(),
                operativo: versionStatus,
                expendedoras: z.array(
                  versionStatus.extend({
                    moduloId: z.string(),
                    nombre: z.string(),
                    identificador: z.string(),
                  }),
                ),
              }),
            ),
          }),
          "Estado de versiones",
        ),
      },
    }),
  );
  registry.registerPath(
    defineRoute({
      method: "post",
      path: "/api/releases/paquetes",
      tags,
      summary: "Registrar un paquete",
      access,
      request: jsonBody(
        z.object({
          component,
          version: z.string(),
          platform: z.string(),
          image: z.string(),
          digest: z.string(),
          notas: z.string().optional(),
        }),
      ),
      errors: [409],
      responses: { 201: json(releasePackage, "Paquete registrado") },
    }),
  );
  registry.registerPath(
    defineRoute({
      method: "put",
      path: "/api/releases/canales/{component}",
      tags,
      summary: "Configurar un canal de versiones",
      access,
      request: {
        params: idParams("component"),
        ...jsonBody(
          z.object({
            generalVersion: z.string().nullable().optional(),
            pilotVersion: z.string().nullable().optional(),
            pilotProjects: z.array(z.string()).optional(),
          }),
        ),
      },
      errors: [404],
      responses: { 200: json(channel, "Canal actualizado") },
    }),
  );
};
