import { z } from "../shared/zod";
import { isUuid } from "../../helpers/uuid";
import type { ConnectionSubject } from "../../datasources/heartbeat/connection-history.datasource";

const DAY_MS = 24 * 60 * 60 * 1000;
/** Default period: the last 7 days. */
const DEFAULT_DAYS = 7;
/** Longest period asked at once. */
const MAX_DAYS = 92;
const SUBJECTS: ConnectionSubject[] = ["instalacion", "modulo"];

const text = (value: unknown) => (typeof value === "string" ? value.trim() : "");

/** An instant as epoch milliseconds or an ISO date; undefined when absent, NaN when invalid. */
const instant = (value: unknown): number | undefined => {
  const raw = text(value);
  if (!raw) return undefined;
  return /^\d+$/.test(raw) ? Number(raw) : Date.parse(raw);
};


export const connectionHistoryQuerySchema = (now: () => number = Date.now) => z.object({
  desde: z.unknown().optional(),
  hasta: z.unknown().optional(),
  proyecto: z.unknown().optional(),
  modulo: z.unknown().optional(),
  sujeto: z.unknown().optional(),
  page: z.unknown().optional(),
  limit: z.unknown().optional(),
}).transform((body, ctx) => {
    const hasta = instant(body.hasta) ?? now();
    const desde = instant(body.desde) ?? hasta - DEFAULT_DAYS * DAY_MS;
    if (!Number.isFinite(desde) || !Number.isFinite(hasta)) { ctx.addIssue({ code: "custom", message: "'desde' y 'hasta' deben ser fechas válidas" }); return z.NEVER; }
    if (desde >= hasta) { ctx.addIssue({ code: "custom", message: "'desde' debe ser anterior a 'hasta'" }); return z.NEVER; }
    if (hasta - desde > MAX_DAYS * DAY_MS) { ctx.addIssue({ code: "custom", message: `El periodo no puede ser mayor a ${MAX_DAYS} días` }); return z.NEVER; }

    const proyectoId = text(body.proyecto) || undefined;
    const moduloId = text(body.modulo) || undefined;
    if (proyectoId && !isUuid(proyectoId)) { ctx.addIssue({ code: "custom", message: "'proyecto' no es válido" }); return z.NEVER; }
    if (moduloId && !isUuid(moduloId)) { ctx.addIssue({ code: "custom", message: "'modulo' no es válido" }); return z.NEVER; }

    const sujetoRaw = text(body.sujeto);
    if (sujetoRaw && !SUBJECTS.includes(sujetoRaw as ConnectionSubject)) { ctx.addIssue({ code: "custom", message: "'sujeto' debe ser 'instalacion' o 'modulo'" }); return z.NEVER; }
    const sujeto = (sujetoRaw || undefined) as ConnectionSubject | undefined;

    const page = Math.max(1, Math.floor(Number(body.page)) || 1);
    const limit = Math.min(100, Math.max(1, Math.floor(Number(body.limit)) || 50));
    return { desde, hasta, page, limit, proyectoId, moduloId, sujeto } as { desde: number; hasta: number; page: number; limit: number; proyectoId?: string; moduloId?: string; sujeto?: ConnectionSubject };

});

export const ConnectionHistoryQuerySchema = connectionHistoryQuerySchema();

export type ConnectionHistoryQueryDto = z.infer<typeof ConnectionHistoryQuerySchema>;

export const ConnectionHistoryQueryInputSchema = z.object({
  desde: z.string().optional().meta({ description: "Fecha ISO o milisegundos desde Unix epoch." }),
  hasta: z.string().optional().meta({ description: "Fecha ISO o milisegundos desde Unix epoch." }),
  proyecto: z.string().optional().meta({ description: "UUID del proyecto." }),
  modulo: z.string().optional().meta({ description: "UUID del módulo." }),
  sujeto: z.enum(["instalacion", "modulo"]).optional(),
  page: z.string().optional().meta({ description: "Página, por defecto 1." }),
  limit: z.string().optional().meta({ description: "Tamaño de página, por defecto 50 y máximo 100." }),
}).refine((query) => ConnectionHistoryQuerySchema.safeParse(query).success).meta({ id: "ConnectionHistoryQueryInput" });
