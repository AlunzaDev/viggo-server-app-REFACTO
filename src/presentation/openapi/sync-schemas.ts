import { RELEASE_PLATFORMS } from "@alunzadev/viggo-contracts";
import { MOBILE_OPERATION_STATUSES } from "../../domain/datasources/mobile/mobile-operation.datasource";
import { REMOTE_SUPPORT_PROVIDERS } from "../../domain/entities/parking/remote-support.entity";
import { ApiErrorSchema } from "./common";
import { ModuleLevelsSchema, UserAppSchema, UserRoleSchema, UserModuleSchema } from "./schemas";
import { z } from "./zod";

const text = z.string();
const number = z.number();
const optionalNumber = number.optional();
const date = z.iso.datetime();
const coordinates = z.array(number);
const projectCoordinates = z.union([coordinates, z.array(coordinates)]);
const jsonObject = z.record(z.string(), z.unknown());

export const SyncInstallationRecordSchema = z.strictObject({
  id: text,
  installationId: text,
  proyectoId: text,
  proyectoNombre: text,
  proyectoIdentificador: text,
  localApiBaseUrl: text,
  serverIp: text,
  serverMac: text,
  browserCoordinates: z.array(number).length(2).optional(),
  browserLocationAccuracy: optionalNumber,
  browserLocationCapturedAt: optionalNumber,
  status: z.enum(["pending", "approved", "rejected"]),
  requestedByUserId: text,
  requestedByUserName: text,
  requestedAt: number,
  reviewedByUserId: text,
  reviewedByUserName: text,
  reviewedAt: optionalNumber,
  reviewNote: text,
  syncTokenIssuedAt: number,
  syncTokenDeliveredAt: number,
  syncTokenRotationRequestedAt: number,
  hasAdminCallToken: z.boolean(),
  lastCommandPollAt: number,
  updatedAt: number,
}).meta({ id: "SyncInstallationRecord" });

export const SyncLinkProjectSchema = z.strictObject({
  id: text,
  nombre: text,
  identificador: text,
  codigoProyecto: text,
  ciudad: text,
}).meta({ id: "SyncLinkProject" });

const projectRemoteSupport = z.strictObject({
  provider: z.enum(REMOTE_SUPPORT_PROVIDERS),
  enabled: z.boolean(),
  baseUrl: text,
  groupId: text,
  updatedAt: date,
});
export const SyncProjectDocumentSchema = z.strictObject({
  _id: text,
  nombre: text,
  coordinates: projectCoordinates,
  ciudad: text,
  direccion: text,
  identificador: text,
  codigoProyecto: text,
  serverIp: text,
  serverMac: text,
  localApiBaseUrl: text,
  remoteSupport: projectRemoteSupport.optional(),
  img: text,
  descripcion: text,
  zonaHoraria: text,
  capacidad: number.nullable(),
  estado: z.boolean(),
}).meta({ id: "SyncProjectDocument" });

const deviceFields = {
  nombre: text,
  tipo: text,
  estado: z.boolean(),
  identificador: text,
  ip: text,
  mac: text,
  ubicacion: text,
  coordinates,
  descripcion: text,
};
const submodule = z.strictObject({ submoduloId: text, ...deviceFields });
const moduleRemoteSupport = z.strictObject({
  provider: z.enum(REMOTE_SUPPORT_PROVIDERS),
  enabled: z.boolean(),
  deviceName: text,
  deviceId: text,
  groupId: text,
  baseUrl: text,
  supportUrl: text,
  desktopUrl: text,
  terminalUrl: text,
  linkedAt: date.optional(),
  updatedAt: date.optional(),
});
export const SyncModuleDocumentSchema = z.strictObject({
  _id: text,
  proyecto: text,
  ...deviceFields,
  remoteSupport: moduleRemoteSupport.optional(),
  submodulos: z.array(submodule),
}).meta({ id: "SyncModuleDocument" });

export const SyncPensionDocumentSchema = z.strictObject({
  _id: text,
  proyecto: text,
  nombre: text,
  validez: z.array(z.strictObject({
    weekDay: number,
    from: z.array(number).length(2),
    to: z.array(number).length(2),
  })),
  precio: number,
  descripcion: text,
  estado: z.boolean(),
  cancelledAt: optionalNumber,
  cancelledBy: text.optional(),
  cancellationReason: text,
}).meta({ id: "SyncPensionDocument" });

export const SyncPensionPassDocumentSchema = z.strictObject({
  _id: text,
  usuario: text.optional(),
  name: text,
  pension: text,
  idPass: text,
  vigent: z.boolean(),
  created: number,
  from: number,
  to: number,
  estado: z.boolean(),
  antiPassback: z.boolean(),
}).meta({ id: "SyncPensionPassDocument" });

export const SyncUserDocumentSchema = z.strictObject({
  _id: text,
  nombre: text,
  apellido: text,
  correo: text,
  telefono: text,
  coordinates,
  password: text.meta({ description: "Hash de contraseña para el acceso offline de OPERATIVO." }),
  emailValidated: z.boolean(),
  rol: UserRoleSchema,
  parkings: z.array(text),
  allowedApps: z.array(UserAppSchema),
  appPermissions: z.array(z.strictObject({ app: UserAppSchema, permissionProfileId: text })),
  nacimiento: optionalNumber,
  img: text,
  estado: z.boolean(),
  google: z.boolean(),
}).meta({ id: "SyncUserDocument" });

export const SyncPermissionProfileDocumentSchema = z.strictObject({
  _id: text,
  app: UserAppSchema,
  nombre: text,
  descripcion: text,
  modules: z.array(UserModuleSchema),
  levels: ModuleLevelsSchema,
  estado: z.boolean(),
}).meta({ id: "SyncPermissionProfileDocument" });

export const SyncConfigurationSchema = z.strictObject({
  version: number,
  proyecto: SyncProjectDocumentSchema,
  modulos: z.array(SyncModuleDocumentSchema),
  pensiones: z.array(SyncPensionDocumentSchema),
  pensionPasses: z.array(SyncPensionPassDocumentSchema),
}).meta({ id: "SyncConfiguration" });

export const SyncAccessSnapshotSchema = z.strictObject({
  version: number,
  proyectoId: text,
  users: z.array(SyncUserDocumentSchema),
  permissionProfiles: z.array(SyncPermissionProfileDocumentSchema),
}).meta({ id: "SyncAccessSnapshot" });

export const SyncAccessUserSchema = z.strictObject({
  user: SyncUserDocumentSchema,
  permissionProfile: SyncPermissionProfileDocumentSchema.nullable(),
}).meta({ id: "SyncAccessUser" });

export const SyncLinkStatusSchema = z.strictObject({
  request: SyncInstallationRecordSchema.optional(),
  proyecto: SyncProjectDocumentSchema.nullable(),
  oneTimeSyncToken: text.nullable(),
}).meta({ id: "SyncLinkStatus" });

export const SyncProjectMismatchSchema = z.strictObject({
  ...ApiErrorSchema.shape,
  code: z.literal("SYNC_PROJECT_MISMATCH"),
  statusCode: z.literal(403),
  message: z.literal("El proyecto no pertenece a esta instalacion"),
  error: z.literal("El proyecto no pertenece a esta instalacion"),
  details: z.null(),
}).meta({ id: "SyncProjectMismatch" });

export const SyncLinkConflictSchema = z.strictObject({
  ...ApiErrorSchema.shape,
  code: z.literal("CONFLICT"),
  statusCode: z.literal(409),
  message: z.literal("Esta instalacion ya fue aprobada para otro proyecto"),
  error: z.literal("Esta instalacion ya fue aprobada para otro proyecto"),
  details: z.strictObject({ request: SyncInstallationRecordSchema }),
}).meta({ id: "SyncLinkConflict" });

export const SyncCommandSchema = z.strictObject({
  operationId: text,
  idempotencyKey: text,
  type: text,
  installationId: text,
  proyectoId: text,
  userId: text,
  payload: jsonObject.meta({ description: "Payload JSON almacenado de la operación, sin proyección." }),
  result: z.union([jsonObject, z.array(z.unknown())]).optional().meta({ description: "Resultado JSON informado por OPERATIVO." }),
  status: z.enum(MOBILE_OPERATION_STATUSES),
  error: text,
  attempts: number,
  maxAttempts: number,
  nextRetryAt: optionalNumber,
  claimedAt: optionalNumber,
  lastAttemptAt: optionalNumber,
  processingDeadlineAt: optionalNumber,
  completedAt: optionalNumber,
  expiresAt: optionalNumber,
  createdAt: number,
  updatedAt: number,
}).meta({ id: "SyncCommand" });

export const SyncCommandResponseSchema = z.strictObject({ operation: SyncCommandSchema });
export const SyncCommandCompletionInputSchema = z.object({
  success: z.boolean().optional(),
  result: z.union([jsonObject, z.array(z.unknown())]).optional(),
  error: z.string().nullable().optional(),
}).meta({ id: "SyncCommandCompletionInput" });

export const SyncHeartbeatReceiptSchema = z.union([
  z.strictObject({ accepted: z.literal(true), proyectoId: text, receivedAt: number }),
  z.strictObject({ accepted: z.literal(false), proyectoId: text, reason: z.literal("PROJECT_NOT_FOUND") }),
]).meta({ id: "SyncHeartbeatReceipt" });

export const SyncNewEventSchema = z.strictObject({
  accepted: z.literal(true), duplicate: z.literal(false), eventId: text,
}).meta({ id: "SyncNewEvent" });
export const SyncDuplicateEventSchema = z.strictObject({
  accepted: z.literal(true), duplicate: z.literal(true), eventId: text.optional(),
}).meta({ id: "SyncDuplicateEvent" });

const desiredRelease = z.strictObject({
  version: text,
  image: text,
  digest: text,
  platform: z.enum(RELEASE_PLATFORMS),
  channel: z.enum(["general", "pilot"]),
}).nullable();
export const SyncDesiredReleasesSchema = z.strictObject({
  operativo: desiredRelease,
  expendedora: z.strictObject(Object.fromEntries(RELEASE_PLATFORMS.map((platform) => [platform, desiredRelease]))),
}).meta({ id: "SyncDesiredReleases" });
