import { ApiErrorSchema } from "./common";
import { SyncInstallationRecordSchema } from "./sync-schemas";
import { z } from "./zod";

const text = z.string();
const number = z.number();
const nullableNumber = number.nullable();
const jsonObject = z.record(z.string(), z.unknown());
const jsonArray = z.array(z.unknown());
const nonNullJson = z.union([text, number, z.boolean(), jsonObject, jsonArray]);
const jsonValue = nonNullJson.nullable();
const presence = z.enum(["online", "degraded", "offline"]);
const counts = z.strictObject({ total: number, online: number, offline: number, pending: number });

export const InstallationRequestResponseSchema = z.strictObject({
  request: SyncInstallationRecordSchema,
}).meta({ id: "InstallationRequestResponse" });

export const InstallationRequestsResponseSchema = z.strictObject({
  items: z.array(SyncInstallationRecordSchema),
  total: z.number(),
}).meta({ id: "InstallationRequestsResponse" });

export const InstallationConnectivitySchema = z.strictObject({
  installationId: text,
  proyectoId: text,
  proyectoNombre: text,
  approvalStatus: z.enum(["pending", "approved", "rejected"]),
  connectivityStatus: presence,
  lastCommandPollAt: nullableNumber,
  lastCommandPollAgeMs: nullableNumber,
  onlineThresholdMs: z.literal(15000),
  degradedThresholdMs: z.literal(60000),
  serverTime: number,
}).meta({ id: "InstallationConnectivity" });

const localProject = z.strictObject({
  id: text,
  nombre: text,
  identificador: text,
  localApiBaseUrl: text,
});

const storedHeartbeat = z.strictObject({
  proyectoId: text,
  installationId: text,
  source: text,
  generatedAt: number,
  receivedAt: number,
  summary: z.union([jsonObject, jsonArray]),
  modules: jsonArray,
  metadata: jsonObject.optional(),
}).meta({
  id: "StoredProjectHeartbeat",
  description: "Summary, modules y metadata son JSON de OPERATIVO almacenados sin proyección de sus campos internos.",
});

const liveHeartbeat = z.strictObject({
  mode: z.literal("live"),
  source: z.literal("local-query"),
  project: localProject,
  snapshot: storedHeartbeat,
  fallbackSnapshot: storedHeartbeat.nullable(),
}).meta({ id: "LiveProjectHeartbeat" });

const fallbackHeartbeat = z.strictObject({
  mode: z.literal("snapshot"),
  source: z.literal("stored-snapshot"),
  project: localProject,
  snapshot: storedHeartbeat,
  liveError: nonNullJson,
}).meta({ id: "FallbackProjectHeartbeat" });

export const LocalHeartbeatResponseSchema = z.union([liveHeartbeat, fallbackHeartbeat]).meta({ id: "LocalHeartbeatResponse" });

const unavailableDetails = z.strictObject({
  mode: z.literal("unavailable"),
  snapshot: z.null(),
  liveError: nonNullJson,
});

export const LocalHeartbeatConflictSchema = z.strictObject({
  ...ApiErrorSchema.shape,
  statusCode: z.literal(409),
  code: z.literal("CONFLICT"),
  message: z.literal("El proyecto no tiene URL local configurada"),
  error: z.literal("El proyecto no tiene URL local configurada"),
  details: unavailableDetails.extend({ liveError: z.literal("El proyecto no tiene URL local configurada") }),
}).meta({ id: "LocalHeartbeatConflict" });

export const LocalHeartbeatUnavailableSchema = z.strictObject({
  ...ApiErrorSchema.shape,
  statusCode: z.literal(503),
  code: z.literal("SERVICE_UNAVAILABLE"),
  details: unavailableDetails,
}).meta({ id: "LocalHeartbeatUnavailable" });

const groupedAmount = z.strictObject({ _id: text.nullable(), count: number, amount: number });
const groupedSession = z.strictObject({ _id: text.nullable(), count: number, expected: number, received: number, change: number });
const reportRows = z.array(jsonObject).meta({ description: "Filas del espejo operativo, convertidas a camelCase sin una proyección fija." });

export const LocalSnapshotResponseSchema = z.strictObject({
  project: localProject.extend({
    adminCallToken: text.meta({ description: "Credencial de llamada local incluida por el datasource histórico actual." }),
  }),
  snapshot: z.strictObject({
    mode: z.literal("cloud-history"),
    generatedAt: number,
    range: z.strictObject({ from: number, to: number }),
    summary: z.strictObject({
      tickets: z.strictObject({ total: number, paid: number, unpaid: number, amount: number }),
      payments: z.array(groupedAmount),
      cashSessions: z.array(groupedSession),
      cashMovements: z.array(groupedAmount),
      openShifts: number,
    }),
    openShifts: reportRows,
    recent: z.strictObject({ tickets: reportRows, cashSessions: reportRows, cashMovements: reportRows }),
  }),
}).meta({ id: "LocalSnapshotResponse" });

export const LocalDeviceBindingResponseSchema = (action: "approve" | "reject") => z.strictObject({
  status: z.literal("ok"),
  action: z.literal(action),
  local: jsonValue.meta({ description: "Respuesta JSON de OPERATIVO reenviada sin proyección." }),
  heartbeat: liveHeartbeat.nullable(),
});

export const LocalRemoteErrorSchema = z.strictObject({
  ...ApiErrorSchema.shape,
  details: z.strictObject({ localStatus: number, localError: jsonValue.optional() }),
}).meta({ id: "LocalRemoteError" });

export const HeartbeatOverviewSchema = z.strictObject({
  generadoEn: number,
  resumen: z.strictObject({
    proyectos: number,
    instalaciones: z.strictObject({ online: number, degraded: number, offline: number, sin_instalacion: number }),
    modulos: counts,
    modulosSinEstadoVigente: number,
  }),
  proyectos: z.array(z.strictObject({
    proyectoId: text,
    nombre: text,
    identificador: text,
    ciudad: text,
    ubicacion: z.strictObject({ lat: number, lng: number }).nullable(),
    instalacion: z.strictObject({
      estado: z.enum(["online", "degraded", "offline", "sin_instalacion"]),
      installationId: text.nullable(),
      ultimoContacto: nullableNumber,
    }),
    estadosVigentes: z.boolean(),
    snapshotRecibido: nullableNumber,
    modulos: counts,
    ultimoHeartbeat: nullableNumber,
  })),
}).meta({ id: "HeartbeatOverview" });

const connectionSubjectFields = {
  proyectoId: text,
  proyectoNombre: text,
  moduloId: text.nullable(),
  moduloNombre: text.nullable(),
  moduloIdentificador: text.nullable(),
};
const connectionStatus = z.enum(["online", "offline", "pending"]);

export const ConnectionHistoryResponseSchema = z.strictObject({
  desde: number,
  hasta: number,
  total: number,
  page: number,
  limit: number,
  totalPages: number,
  events: z.array(z.strictObject({
    id: text,
    ...connectionSubjectFields,
    installationId: text,
    fromStatus: connectionStatus,
    toStatus: connectionStatus,
    occurredAt: number,
  })),
}).meta({ id: "ConnectionHistoryResponse" });

export const ConnectionDowntimeResponseSchema = z.strictObject({
  desde: number,
  hasta: number,
  items: z.array(z.strictObject({
    ...connectionSubjectFields,
    caidas: number,
    minutosSinConexion: number,
  })),
}).meta({ id: "ConnectionDowntimeResponse" });
