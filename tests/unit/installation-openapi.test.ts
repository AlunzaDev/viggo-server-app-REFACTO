import { describe, expect, it } from "vitest";
import { parseApiError } from "@alunzadev/viggo-contracts/api";
import {
  connectionHistoryQuerySchema,
  ConnectionHistoryQueryInputSchema,
} from "../../src/domain/dtos/heartbeat/connection-history-query.dto";
import { buildOpenApiDocument } from "../../src/presentation/openapi/document";
import {
  ConnectionDowntimeResponseSchema,
  ConnectionHistoryResponseSchema,
  HeartbeatOverviewSchema,
  InstallationConnectivitySchema,
  LocalDeviceBindingResponseSchema,
  LocalHeartbeatConflictSchema,
  LocalHeartbeatResponseSchema,
  LocalHeartbeatUnavailableSchema,
  LocalSnapshotResponseSchema,
} from "../../src/presentation/openapi/installation-schemas";
import { installationsDocs } from "../../src/presentation/routes/installations/installations.openapi";
import { localProjectsDocs } from "../../src/presentation/routes/local-projects/local-projects.openapi";
import { heartbeatDocs } from "../../src/presentation/routes/heartbeat/heartbeat.openapi";
import { createResponseValidator } from "../support/published-response";

const project = { id: "p", nombre: "Estacionamiento", identificador: "p", localApiBaseUrl: "" };
const snapshot = {
  proyectoId: "p", installationId: "i", source: "operativo", generatedAt: 100,
  receivedAt: 200, summary: { tickets: 3 }, modules: [{ id: "m", heartbeatStatus: "online" }],
  metadata: { proyectoNombre: "Estacionamiento", proyectoIdentificador: "p" },
};
const live = { mode: "live", source: "local-query", project, snapshot, fallbackSnapshot: null };
const stored = { mode: "snapshot", source: "stored-snapshot", project, snapshot, liveError: "Sin conexión" };
const unavailable = { mode: "unavailable", snapshot: null, liveError: "Sin conexión" };
const error = (statusCode: number, code: string) => ({
  ok: false, message: "Sin conexión", error: "Sin conexión", statusCode, code, details: unavailable,
});
const counts = { total: 1, online: 0, offline: 0, pending: 1 };
const subject = { proyectoId: "p", proyectoNombre: "Estacionamiento", moduloId: null, moduloNombre: null, moduloIdentificador: null };

describe("OpenAPI de instalaciones y heartbeat", () => {
  it("publica la desvinculación permanente con SUPER y la rotación con 202", () => {
    const document = buildOpenApiDocument([installationsDocs, localProjectsDocs, heartbeatDocs]);
    expect(document.paths?.["/api/installations/{id}/unlink-permanent"]?.patch).toMatchObject({
      "x-access": { auth: "session", apps: ["ADMIN_WEB"], roles: ["SUPER_ROLE"], modules: [["installations"]] },
    });
    const rotation = document.paths?.["/api/installations/{id}/rotate-token"]?.post;
    expect(rotation?.responses?.[202]).toBeDefined();
    expect(rotation?.responses?.[200]).toBeUndefined();
  });

  it("conserva el estado de conectividad cuando nunca hubo contacto", () => {
    expect(InstallationConnectivitySchema.safeParse({
      installationId: "i", proyectoId: "p", proyectoNombre: "Estacionamiento", approvalStatus: "approved",
      connectivityStatus: "offline", lastCommandPollAt: null, lastCommandPollAgeMs: null,
      onlineThresholdMs: 15000, degradedThresholdMs: 60000, serverTime: 200,
    }).success).toBe(true);
  });

  it("acepta el heartbeat en vivo con fallback nulo", () => {
    expect(LocalHeartbeatResponseSchema.safeParse(live).success).toBe(true);
  });

  it("acepta el snapshot 200 con liveError", () => {
    expect(LocalHeartbeatResponseSchema.safeParse(stored).success).toBe(true);
  });

  it("rechaza el snapshot de respaldo sin liveError", () => {
    expect(LocalHeartbeatResponseSchema.safeParse({ ...stored, liveError: undefined }).success).toBe(false);
  });

  it("exige los datos adicionales del 409", () => {
    const message = "El proyecto no tiene URL local configurada";
    const body = { ...error(409, "CONFLICT"), message, error: message, details: { ...unavailable, liveError: message } };
    expect(LocalHeartbeatConflictSchema.safeParse(body).success).toBe(true);
    expect(LocalHeartbeatConflictSchema.safeParse({ ...body, details: null }).success).toBe(false);
  });

  it("exige los datos adicionales del 503", () => {
    const body = error(503, "SERVICE_UNAVAILABLE");
    expect(LocalHeartbeatUnavailableSchema.safeParse(body).success).toBe(true);
    expect(LocalHeartbeatUnavailableSchema.safeParse({ ...body, details: { mode: "unavailable", snapshot: null } }).success).toBe(false);
  });

  it("la vinculación devuelve heartbeat en vivo o null, no el snapshot de respaldo", () => {
    const schema = LocalDeviceBindingResponseSchema("approve");
    const body = { status: "ok", action: "approve", local: { success: true }, heartbeat: null };
    expect(schema.safeParse(body).success).toBe(true);
    expect(schema.safeParse({ ...body, heartbeat: live }).success).toBe(true);
    expect(schema.safeParse({ ...body, heartbeat: stored }).success).toBe(false);
  });

  it("representa las agrupaciones del histórico en la nube", () => {
    const body = {
      project: { ...project, adminCallToken: "" },
      snapshot: {
        mode: "cloud-history", generatedAt: 200, range: { from: 100, to: 200 },
        summary: {
          tickets: { total: 1, paid: 1, unpaid: 0, amount: 42.5 },
          payments: [{ _id: "succeeded", count: 1, amount: 42.5 }],
          cashSessions: [{ _id: "completed", count: 1, expected: 42.5, received: 50, change: 7.5 }],
          cashMovements: [{ _id: "in", count: 1, amount: 42.5 }], openShifts: 0,
        },
        openShifts: [], recent: { tickets: [{ horaInicio: 100, monto: 42.5 }], cashSessions: [], cashMovements: [] },
      },
    };
    expect(LocalSnapshotResponseSchema.safeParse(body).success).toBe(true);
  });

  it("representa proyectos sin instalación, ubicación ni contacto", () => {
    const body = {
      generadoEn: 200,
      resumen: {
        proyectos: 1, instalaciones: { online: 0, degraded: 0, offline: 0, sin_instalacion: 1 },
        modulos: { total: 0, online: 0, offline: 0, pending: 0 }, modulosSinEstadoVigente: 1,
      },
      proyectos: [{
        proyectoId: "p", nombre: "Estacionamiento", identificador: "p", ciudad: "Morelia", ubicacion: null,
        instalacion: { estado: "sin_instalacion", installationId: null, ultimoContacto: null },
        estadosVigentes: false, snapshotRecibido: null, modulos: counts, ultimoHeartbeat: null,
      }],
    };
    expect(HeartbeatOverviewSchema.safeParse(body).success).toBe(true);
  });

  it("publica el historial de conexión y su resumen como { items, total }", () => {
    const event = { ...subject, id: "e", installationId: "i", fromStatus: "online", toStatus: "offline", occurredAt: 150 };
    expect(ConnectionHistoryResponseSchema.safeParse({ items: [event], total: 1 }).success).toBe(true);
    expect(ConnectionHistoryResponseSchema.safeParse({ events: [event], total: 1 }).success).toBe(false);
    expect(ConnectionDowntimeResponseSchema.safeParse({ items: [{ ...subject, caidas: 1, minutosSinConexion: 5 }], total: 1 }).success).toBe(true);
    expect(ConnectionDowntimeResponseSchema.safeParse({ desde: 100, hasta: 200, items: [], total: 0 }).success).toBe(false);
  });

  it("valida estados remotos por rango sin sustituir un estado explícito", async () => {
    const document = buildOpenApiDocument([localProjectsDocs]);
    const validate = createResponseValidator(JSON.parse(JSON.stringify(document)));
    const path = "/api/local-projects/{projectId}/modules/{moduleId}/device-binding/approve";
    const body = { ok: false, message: "Error local", error: "Error local", code: parseApiError({}, 418).code, statusCode: 418 };
    await validate(Response.json({ ...body, details: { localStatus: 418 } }, { status: 418 }), "PATCH", path);
    await expect(validate(Response.json({ ...body, details: null }, { status: 418 }), "PATCH", path)).rejects.toThrow(/cuerpo fuera del spec/);
    const internal = {
      ...body, statusCode: 500, code: "INTERNAL_ERROR", message: "Ocurrió un error inesperado",
      error: "Ocurrió un error inesperado", details: null,
    };
    await validate(Response.json(internal, { status: 500 }), "PATCH", path);
  });

  it("conserva la interpretación de la query publicada y el DTO real", () => {
    const input = { desde: "100", hasta: "200", sujeto: "modulo", page: "2", limit: "100" };
    const schema = connectionHistoryQuerySchema(() => 200);
    const published = ConnectionHistoryQueryInputSchema.parse(input);
    expect(schema.parse(published)).toEqual(schema.parse(input));
    expect(schema.parse(published)).toMatchObject({ desde: 100, hasta: 200, sujeto: "modulo", page: 2, limit: 100 });
    expect(ConnectionHistoryQueryInputSchema.safeParse({ desde: "ayer" }).success).toBe(false);
    expect(ConnectionHistoryQueryInputSchema.safeParse({ proyecto: "no-es-uuid" }).success).toBe(false);
  });
});
