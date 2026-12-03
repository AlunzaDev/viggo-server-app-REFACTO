import { z } from "../shared/zod";
import { isUserAppAccess, USER_APP_VALUES } from "../../constants";

const isObject = (value: unknown): value is Record<string, unknown> => Boolean(value) && typeof value === "object" && !Array.isArray(value);
const finite = (value: unknown) => (Number.isFinite(Number(value)) ? Number(value) : undefined);

export const SyncEventSchema = z.object({
  eventId: z.unknown().optional(),
  proyectoId: z.unknown().optional(),
  eventType: z.unknown().optional(),
  aggregateId: z.unknown().optional(),
  occurredAt: z.unknown().optional(),
  sourcePosition: z.unknown().optional(),
  payload: z.unknown().optional(),
}).transform((body, ctx) => {
    const eventId = String(body.eventId ?? "").trim();
    const proyectoId = String(body.proyectoId ?? "").trim();
    const eventType = String(body.eventType ?? "").trim();
    const aggregateId = String(body.aggregateId ?? "").trim();
    const occurredAt = Number(body.occurredAt);
    if (!eventId || !proyectoId || !eventType || !aggregateId) { ctx.addIssue({ code: "custom", message: "eventId, proyectoId, eventType y aggregateId son requeridos" }); return z.NEVER; }
    if (!Number.isFinite(occurredAt)) { ctx.addIssue({ code: "custom", message: "occurredAt debe ser numerico" }); return z.NEVER; }
    if (!isObject(body.payload)) { ctx.addIssue({ code: "custom", message: "payload debe ser un objeto" }); return z.NEVER; }
    return {
      eventId, proyectoId, eventType, aggregateId, occurredAt,
      sourcePosition: body.sourcePosition === undefined ? undefined : String(body.sourcePosition),
      payload: body.payload,
    };
});
export type SyncEventDto = z.infer<typeof SyncEventSchema>;

export const HeartbeatSnapshotSchema = z.object({
  proyectoId: z.unknown().optional(),
  generatedAt: z.unknown().optional(),
  source: z.unknown().optional(),
  summary: z.unknown().optional(),
  modules: z.unknown().optional(),
  metadata: z.unknown().optional(),
}).transform((body, ctx) => {
    const proyectoId = String(body.proyectoId ?? "").trim();
    const generatedAt = Number(body.generatedAt);
    if (!proyectoId) { ctx.addIssue({ code: "custom", message: "proyectoId es requerido" }); return z.NEVER; }
    if (!Number.isFinite(generatedAt)) { ctx.addIssue({ code: "custom", message: "generatedAt debe ser numerico" }); return z.NEVER; }
    if (!body.summary || typeof body.summary !== "object") { ctx.addIssue({ code: "custom", message: "summary es requerido" }); return z.NEVER; }
    if (!Array.isArray(body.modules)) { ctx.addIssue({ code: "custom", message: "modules debe ser un arreglo" }); return z.NEVER; }
    return {
      proyectoId,
      generatedAt,
      source: String(body.source ?? "operativo-sync").trim() || "operativo-sync",
      summary: body.summary as Record<string, unknown>,
      modules: body.modules.filter(isObject),
      metadata: isObject(body.metadata) ? body.metadata : undefined,
    };
});
export type HeartbeatSnapshotDto = z.infer<typeof HeartbeatSnapshotSchema>;

export const InstallationLinkRequestSchema = z.object({
  localApiBaseUrl: z.unknown().optional(),
  serverIp: z.unknown().optional(),
  serverMac: z.unknown().optional(),
  browserCoordinates: z.unknown().optional(),
  browserLocationAccuracy: z.unknown().optional(),
  browserLocationCapturedAt: z.unknown().optional(),
  requestedByUserId: z.unknown().optional(),
  requestedByUserName: z.unknown().optional(),
}).transform((body) => {
    const raw = Array.isArray(body.browserCoordinates) ? body.browserCoordinates : [];
    const longitude = Number(raw[0]), latitude = Number(raw[1]);
    return {
      localApiBaseUrl: String(body.localApiBaseUrl ?? ""),
      serverIp: String(body.serverIp ?? ""),
      serverMac: String(body.serverMac ?? ""),
      browserCoordinates: raw.length === 2 && Number.isFinite(longitude) && Number.isFinite(latitude) ? [longitude, latitude] as [number, number] : undefined,
      browserLocationAccuracy: finite(body.browserLocationAccuracy),
      browserLocationCapturedAt: finite(body.browserLocationCapturedAt),
      requestedByUserId: String(body.requestedByUserId ?? ""),
      requestedByUserName: String(body.requestedByUserName ?? ""),
    };
});
export type InstallationLinkRequestDto = z.infer<typeof InstallationLinkRequestSchema>;

const lookupText = (field: "correo" | "telefono") => z.unknown().optional().transform((value) => {
  const trimmed = String(value ?? "").trim();
  return field === "correo" ? trimmed.toLowerCase() : trimmed;
}).pipe(z.string().min(1, `${field} es requerido`));
export const AccessUserEmailParamsSchema = z.object({ correo: lookupText("correo") });
export const AccessUserPhoneParamsSchema = z.object({ telefono: lookupText("telefono") });
export const AccessUserLookupSchema = z.object({
  app: z.unknown().optional().transform((value) => String(value ?? "").trim()).transform((value, ctx) => {
    if (!isUserAppAccess(value)) { ctx.addIssue({ code: "custom", message: "app es requerida y debe ser una aplicación válida" }); return z.NEVER; }
    return value;
  }),
});
export type AccessUserLookupDto = z.infer<typeof AccessUserLookupSchema>;

const syncTextInput = z.string().trim().min(1);
const syncNumberInput = z.union([z.number(), z.string().refine((value) => Number.isFinite(Number(value)))]);
const syncJsonObject = z.record(z.string(), z.unknown());

export const SyncEventInputSchema = z.object({
  eventId: syncTextInput,
  proyectoId: syncTextInput,
  eventType: syncTextInput,
  aggregateId: syncTextInput,
  occurredAt: syncNumberInput,
  sourcePosition: z.string().optional(),
  payload: syncJsonObject,
}).meta({ id: "SyncEventInput" });

export const HeartbeatSnapshotInputSchema = z.object({
  proyectoId: syncTextInput,
  generatedAt: syncNumberInput,
  source: z.string().optional(),
  summary: z.union([syncJsonObject, z.array(z.unknown())]),
  modules: z.array(syncJsonObject),
  metadata: syncJsonObject.optional(),
}).meta({ id: "SyncHeartbeatSnapshotInput" });

export const InstallationLinkRequestInputSchema = z.object({
  localApiBaseUrl: z.string().optional(),
  serverIp: z.string().optional(),
  serverMac: z.string().optional(),
  browserCoordinates: z.array(syncNumberInput).length(2).optional(),
  browserLocationAccuracy: syncNumberInput.optional(),
  browserLocationCapturedAt: syncNumberInput.optional(),
  requestedByUserId: z.string().optional(),
  requestedByUserName: z.string().optional(),
}).meta({ id: "SyncInstallationLinkInput" });

export const AccessUserEmailParamsInputSchema = z.object({ correo: syncTextInput });
export const AccessUserPhoneParamsInputSchema = z.object({ telefono: syncTextInput });
export const AccessUserLookupInputSchema = z.object({
  app: z.enum(USER_APP_VALUES),
}).meta({ id: "SyncAccessUserLookupInput" });
