import type { ApiDocs } from "../../openapi/document";
import {
  ACCESS,
  defineRoute,
  jsonResponse as json,
} from "../../openapi/common";
import { z } from "../../openapi/zod";

const access = { ...ACCESS.admin, modules: [["payments"]] };
const numberOrNull = z.number().nullable();
const query = z.object({
  from: z.string().regex(/^\d+$/),
  to: z.string().regex(/^\d+$/),
  projectIds: z.string().optional().describe("UUIDs separados por comas; vacío o 'all' = todos los permitidos"),
});

export const dashboardDocs: ApiDocs = (registry) => {
  registry.registerPath(
    defineRoute({
      method: "get",
      path: "/api/dashboard",
      tags: ["Dashboard"],
      summary: "Consultar indicadores del dashboard",
      access,
      description:
        "Los arreglos analíticos conservan su forma principal; sus objetos se describen como registros por su amplitud.",
      request: { query },
      responses: {
        200: json(
          z.strictObject({
            totalRevenue: z.number(),
            revenueChangePercent: numberOrNull,
            activePensionsCount: z.number(),
            pensionsExpiringSoonCount: z.number(),
            avgStayDurationLabel: z.string(),
            avgTicketRevenue: numberOrNull,
            avgTicketChangePercent: numberOrNull,
            occupancyPercent: numberOrNull,
            carsInside: numberOrNull,
            stayRangesBreakdown: z.array(z.record(z.string(), z.unknown())),
            paymentMethods: z.array(z.record(z.string(), z.unknown())),
            revenueTrend: z.array(z.record(z.string(), z.unknown())),
            hourlyPeaks: z.array(z.record(z.string(), z.unknown())),
            healthProjects: z.array(z.record(z.string(), z.unknown())),
            auditEvents: z.array(z.record(z.string(), z.unknown())),
            partial: z.boolean(),
            failedMetrics: z.array(z.string()),
            coverage: z.array(z.record(z.string(), z.unknown())),
            mixedTimeZones: z.boolean(),
            generatedAt: z.number(),
            range: z.strictObject({ from: z.number(), to: z.number() }),
            currency: z.string(),
          }),
          "Indicadores del dashboard",
        ),
      },
    }),
  );
};
