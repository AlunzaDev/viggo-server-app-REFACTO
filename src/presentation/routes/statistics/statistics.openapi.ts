import type { ApiDocs } from "../../openapi/document";
import {
  ACCESS,
  defineRoute,
  jsonResponse as json,
} from "../../openapi/common";
import { z } from "../../openapi/zod";

const tags = ["Estadísticas"];
const payments = { ...ACCESS.admin, modules: [["payments"]] };
const query = z.object({
  metricas: z.string(),
  desde: z.string(),
  hasta: z.string(),
  proyectos: z.string().optional(),
  agrupar: z.enum(["proyecto", "dia", "hora", "metodo", "tipo"]).optional(),
  comparar: z.enum(["true", "false"]).optional(),
});
const metric = z.strictObject({
  id: z.string(),
  descripcion: z.string(),
  alcance: z.enum(["periodo", "actual"]),
  unidad: z.string(),
  estado: z.enum(["ok", "sin_datos", "no_disponible", "error"]),
  valor: z.unknown(),
  moneda: z.string().optional(),
  serie: z
    .array(z.strictObject({ clave: z.string(), valor: z.unknown() }))
    .optional(),
  anterior: z.unknown().optional(),
  error: z.string().optional(),
});
const response = z.strictObject({
  metricas: z.array(metric),
  cobertura: z.array(
    z.strictObject({
      proyectoId: z.string(),
      zonaHoraria: z.string(),
      ultimoDato: z.number().nullable(),
      rezagoMs: z.number().nullable(),
      desactualizada: z.boolean(),
    }),
  ),
  parcial: z.boolean(),
  zonasMezcladas: z.boolean(),
  generadoEn: z.number(),
});

export const statisticsDocs: ApiDocs = (registry) => {
  registry.registerPath(
    defineRoute({
      method: "get",
      path: "/api/estadisticas/catalogo",
      tags,
      summary: "Consultar catálogo de métricas",
      access: ACCESS.admin,
      responses: {
        200: json(
          z.strictObject({
            metricas: z.record(
              z.string(),
              z.strictObject({
                descripcion: z.string(),
                alcance: z.enum(["periodo", "actual"]),
                unidad: z.string(),
                agrupaciones: z.array(z.string()),
                comparable: z.boolean(),
              }),
            ),
          }),
          "Catálogo de métricas",
        ),
      },
    }),
  );
  registry.registerPath(
    defineRoute({
      method: "get",
      path: "/api/estadisticas",
      tags,
      summary: "Consultar estadísticas",
      access: payments,
      request: { query },
      responses: { 200: json(response, "Estadísticas") },
    }),
  );
  registry.registerPath(
    defineRoute({
      method: "get",
      path: "/api/estadisticas/exportar",
      tags,
      summary: "Exportar estadísticas",
      access: payments,
      request: { query },
      responses: {
        200: {
          description: "Archivo CSV",
          content: { "text/csv": { schema: z.string() } },
        },
      },
    }),
  );
};
