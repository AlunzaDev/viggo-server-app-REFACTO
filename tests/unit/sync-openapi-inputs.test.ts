import { describe, expect, it } from "vitest";
import {
  AccessUserEmailParamsInputSchema, AccessUserEmailParamsSchema,
  AccessUserPhoneParamsInputSchema, AccessUserPhoneParamsSchema,
  AccessUserLookupInputSchema, AccessUserLookupSchema,
  HeartbeatSnapshotInputSchema, HeartbeatSnapshotSchema,
  InstallationLinkRequestInputSchema, InstallationLinkRequestSchema,
  SyncEventInputSchema, SyncEventSchema,
} from "../../src/domain/dtos/sync/sync.dto";
import {
  SyncDuplicateEventSchema, SyncNewEventSchema, SyncProjectMismatchSchema,
  SyncLinkConflictSchema, SyncInstallationRecordSchema, SyncLinkStatusSchema,
  SyncHeartbeatReceiptSchema, SyncCommandSchema,
} from "../../src/presentation/openapi/sync-schemas";
import { buildApiErrorBody } from "@alunzadev/viggo-contracts/api";
import { z } from "../../src/presentation/openapi/zod";

const cases: { name: string; input: z.ZodType; runtime: z.ZodType; value: unknown }[] = [
  { name: "evento", input: SyncEventInputSchema, runtime: SyncEventSchema,
    value: { eventId: " e ", proyectoId: "p", eventType: "test", aggregateId: "a", occurredAt: "12", payload: {} } },
  { name: "heartbeat", input: HeartbeatSnapshotInputSchema, runtime: HeartbeatSnapshotSchema,
    value: { proyectoId: "p", generatedAt: "12", summary: {}, modules: [{ id: "m" }] } },
  { name: "vinculación", input: InstallationLinkRequestInputSchema, runtime: InstallationLinkRequestSchema,
    value: { serverIp: "localhost", browserCoordinates: ["-103", 20], browserLocationCapturedAt: "12" } },
  { name: "correo", input: AccessUserEmailParamsInputSchema, runtime: AccessUserEmailParamsSchema,
    value: { correo: " USER@example.com " } },
  { name: "teléfono", input: AccessUserPhoneParamsInputSchema, runtime: AccessUserPhoneParamsSchema,
    value: { telefono: " 123 " } },
  { name: "aplicación", input: AccessUserLookupInputSchema, runtime: AccessUserLookupSchema,
    value: { app: "OPERATIVE_WEB" } },
];
const request = {
  id: "r", installationId: "i", proyectoId: "p", proyectoNombre: "Plaza", proyectoIdentificador: "plaza",
  localApiBaseUrl: "", serverIp: "", serverMac: "", status: "pending", requestedByUserId: "", requestedByUserName: "",
  requestedAt: 1, reviewedByUserId: "", reviewedByUserName: "", reviewNote: "", syncTokenIssuedAt: 0,
  syncTokenDeliveredAt: 0, syncTokenRotationRequestedAt: 0, hasAdminCallToken: false, lastCommandPollAt: 0, updatedAt: 1,
};

describe("Entradas publicadas de sincronización", () => {
  it.each(cases)("conserva la interpretación de $name", ({ input, runtime, value }) => {
    expect(runtime.parse(input.parse(value))).toEqual(runtime.parse(value));
  });
  it("rechaza eventos sin payload o sin identificador", () => {
    expect(SyncEventInputSchema.safeParse({ eventId: "e" }).success).toBe(false);
    expect(SyncEventInputSchema.safeParse({ eventId: "", proyectoId: "p", eventType: "t", aggregateId: "a", occurredAt: 1, payload: {} }).success).toBe(false);
  });
});

describe("Salidas publicadas de sincronización", () => {
  it("distingue los dos cuerpos de un evento duplicado y el evento nuevo", () => {
    expect(SyncDuplicateEventSchema.safeParse({ accepted: true, duplicate: true }).success).toBe(true);
    expect(SyncDuplicateEventSchema.safeParse({ accepted: true, duplicate: true, eventId: "e" }).success).toBe(true);
    expect(SyncNewEventSchema.safeParse({ accepted: true, duplicate: false, eventId: "e" }).success).toBe(true);
    expect(SyncNewEventSchema.safeParse({ accepted: true, duplicate: false }).success).toBe(false);
  });
  it("conserva el código propio de un proyecto ajeno", () => {
    const body = buildApiErrorBody(403, "El proyecto no pertenece a esta instalacion", "SYNC_PROJECT_MISMATCH");
    expect(SyncProjectMismatchSchema.parse(body)).toEqual(body);
    expect(SyncProjectMismatchSchema.safeParse({ ...body, code: "FORBIDDEN" }).success).toBe(false);
  });
  it("conserva la solicitud completa en details del conflicto", () => {
    const body = buildApiErrorBody(409, "Esta instalacion ya fue aprobada para otro proyecto", "CONFLICT", { request });
    expect(SyncLinkConflictSchema.parse(body)).toEqual(body);
    expect(SyncLinkConflictSchema.safeParse({ ...body, details: null }).success).toBe(false);
  });
  it("no publica los hashes internos de la instalación", () => {
    expect(SyncInstallationRecordSchema.parse(request)).toEqual(request);
    expect(SyncInstallationRecordSchema.safeParse({ ...request, syncTokenHash: "hash" }).success).toBe(false);
  });
  it("permite que una solicitud no visible omita request", () => {
    const body = { proyecto: null, oneTimeSyncToken: null };
    expect(SyncLinkStatusSchema.parse(body)).toEqual(body);
  });
  it("distingue la recepción del heartbeat con proyecto inexistente", () => {
    expect(SyncHeartbeatReceiptSchema.safeParse({ accepted: false, proyectoId: "p", reason: "PROJECT_NOT_FOUND" }).success).toBe(true);
    expect(SyncHeartbeatReceiptSchema.safeParse({ accepted: true, proyectoId: "p", receivedAt: 1 }).success).toBe(true);
  });
  it("mantiene el payload almacenado y rechaza campos extra en la envoltura", () => {
    const command = {
      operationId: "o", idempotencyKey: "key", type: "CREATE_TICKET", installationId: "i", proyectoId: "p", userId: "u",
      payload: {}, status: "processing", error: "", attempts: 1, maxAttempts: 3, createdAt: 1, updatedAt: 2,
    };
    expect(SyncCommandSchema.parse(command)).toEqual(command);
    expect(SyncCommandSchema.safeParse({ ...command, internalId: "db" }).success).toBe(false);
  });
});
