import type { ApiDocs } from "../../openapi/document";
import {
  ACCESS,
  defineRoute,
  idParams,
  jsonResponse as json,
} from "../../openapi/common";
import { z } from "../../openapi/zod";

const tags = ["Ocupación"];
const access = { ...ACCESS.admin, modules: [["installations", "projects"]] };
const occupancy = z.strictObject({
  autosDentro: z.number(),
  capacidad: z.number().nullable(),
  porcentaje: z.number().nullable(),
  lugaresLibres: z.number().nullable(),
});

export const occupancyDocs: ApiDocs = (registry) => {
  registry.registerPath(
    defineRoute({
      method: "get",
      path: "/api/ocupacion",
      tags,
      summary: "Consultar ocupación actual",
      access,
      responses: {
        200: json(
          z.strictObject({
            generadoEn: z.number(),
            resumen: z.strictObject({
              proyectos: z.number(),
              conCapacidad: z.number(),
        autosDentro: z.number(),
        porcentaje: z.number().nullable(),
        lugaresLibres: z.number().nullable(),
            }),
            proyectos: z.array(
              occupancy.extend({
                proyectoId: z.string(),
                nombre: z.string(),
                identificador: z.string(),
                ciudad: z.string(),
                zonaHoraria: z.string(),
                tickets: z.number(),
                pensionados: z.number(),
              }),
            ),
          }),
          "Ocupación de los proyectos",
        ),
      },
    }),
  );
  registry.registerPath(
    defineRoute({
      method: "get",
      path: "/api/ocupacion/{proyectoId}/hoy",
      tags,
      summary: "Consultar ocupación de hoy",
      access,
      request: { params: idParams("proyectoId") },
      errors: [404],
      responses: {
        200: json(
          z.strictObject({
            generadoEn: z.number(),
            proyectoId: z.string(),
            nombre: z.string(),
            zonaHoraria: z.string(),
            capacidad: z.number().nullable(),
            horas: z.array(
              z.strictObject({
                hora: z.string(),
                dentro: z.number(),
                entradas: z.number(),
                salidas: z.number(),
              }),
            ),
          }),
          "Ocupación horaria",
        ),
      },
    }),
  );
};
