import type { ApiDocs } from "../../openapi/document";
import { ACCESS, defineRoute, jsonResponse } from "../../openapi/common";
import { z } from "../../openapi/zod";

const db = z.strictObject({
  status: z.enum(["ok", "down"]),
  latencyMs: z.number().nullable(),
  database: z.string().nullable(),
  host: z.string().nullable(),
  error: z.string().optional(),
});
const sync = z.strictObject({
  service: z.literal("viggo-administrativo-sync"),
  status: z.enum(["ok", "degraded", "down"]),
  approvedInstallations: z.number(),
  onlineInstallations: z.number(),
  degradedInstallations: z.number(),
  offlineInstallations: z.number(),
  queuedCommands: z.number(),
  deadLetterCommands: z.number(),
  onlineThresholdMs: z.number(),
  degradedThresholdMs: z.number(),
  serverTime: z.number(),
});
const worker = z.strictObject({
  status: z.enum(["ok", "degraded"]),
  enabled: z.boolean(),
  runningNow: z.boolean(),
  intervalMinutes: z.number(),
  batchSize: z.number(),
  lastRunStartedAt: z.number().nullable(),
  lastRunFinishedAt: z.number().nullable(),
  lastRunError: z.string(),
});
const retention = z.strictObject({
  status: z.enum(["ok", "degraded"]),
  lastRun: z
    .strictObject({
      startedAt: z.number(),
      finishedAt: z.number(),
      deleted: z.record(z.string(), z.number()),
      complete: z.boolean(),
      error: z.string(),
    })
    .nullable(),
});
const summary = z.strictObject({
  service: z.literal("viggo-administrativo"),
  status: z.enum(["ok", "degraded"]),
  serverTime: z.number(),
  db,
  sync,
  financialWorker: worker,
});
export const healthDocs: ApiDocs = (registry) => {
  for (const [suffix, schema, title] of [
    ["", summary, "Estado general"],
    [
      "/db",
      db.extend({ service: z.literal("viggo-administrativo") }),
      "Base de datos",
    ],
    ["/sync", sync, "Sincronización"],
    ["/financial-worker", worker, "Conciliación financiera"],
    ["/retention", retention, "Retención de datos"],
  ] as const) {
    registry.registerPath(
      defineRoute({
        method: "get",
        path: `/api/health${suffix}`,
        tags: ["Salud"],
        summary: title,
        access: ACCESS.public,
        responses: {
          200: jsonResponse(schema, "Diagnóstico"),
          503: jsonResponse(schema, "Diagnóstico degradado o no disponible"),
        },
      }),
    );
  }
};
