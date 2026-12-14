import { toEpochMs } from "../../helpers/epoch-ms";
import { SUBMODULE_TYPES } from "@alunzadev/viggo-contracts";
import { CustomError } from "../../errors/custom.error";
import {
  parseRemoteSupportProvider,
  RemoteSupportProvider,
} from "./remote-support.entity";
import { ModuleType, parseModuleType } from "./module-type.entity";
import {
  getModuleTypeCapabilities,
  ModuleTypeCapabilities,
} from "./module-type-capabilities.entity";

export const MODULE_SUBMODULE_TYPES = SUBMODULE_TYPES;

export type ModuleSubmoduleType = (typeof MODULE_SUBMODULE_TYPES)[number];

export interface ModuleSubmodule {
  submoduloId: string;
  nombre: string;
  tipo: ModuleSubmoduleType;
  identificador?: string;
  ip?: string;
  mac?: string;
  ubicacion?: string;
  coordinates?: [number, number];
  descripcion?: string;
  estado: boolean;
  /** Last save (epoch ms); edits send it back as `expectedUpdatedAt`. */
  updatedAt?: number;
}

export interface ModuleDeviceBinding {
  fingerprint: string;
  cpuSerial?: string;
  machineId?: string;
  primaryMac?: string;
  boundAt: Date;
  lastSeenAt: Date;
}

export type ModuleDeviceBindingRequestStatus =
  | "PENDING"
  | "APPROVED"
  | "REJECTED";

export interface ModuleDeviceBindingRequest {
  fingerprint: string;
  cpuSerial?: string;
  machineId?: string;
  primaryMac?: string;
  ipAddress?: string;
  locationLabel?: string;
  status: ModuleDeviceBindingRequestStatus;
  requestedAt: Date;
  resolvedAt?: Date;
  notes?: string;
}

export interface ModuleDeviceRuntimeSnapshot {
  fingerprint?: string;
  socketId?: string;
  ipAddress?: string;
  locationLabel?: string;
  connectionStatus?: string;
  heartbeatStatus?: string;
  isConnected: boolean;
  isAuthorized: boolean;
  connectedAt?: Date;
  lastHeartbeatAt?: Date;
  lastDisconnectAt?: Date;
  message?: string;
  sourceInstallationId?: string;
  syncedAt?: Date;
}

export type ModuleRemoteSupportProvider = RemoteSupportProvider;

export interface ModuleRemoteSupport {
  provider: ModuleRemoteSupportProvider;
  enabled: boolean;
  deviceName?: string;
  deviceId?: string;
  groupId?: string;
  baseUrl?: string;
  supportUrl?: string;
  desktopUrl?: string;
  terminalUrl?: string;
  linkedAt?: Date;
  updatedAt?: Date;
}

export interface ModuleEntityOptions {
  id: string;
  nombre: string;
  proyecto: string;
  tipo: ModuleType;
  estado: boolean;
  identificador: string;
  ip?: string;
  mac?: string;
  ubicacion?: string;
  coordinates?: [number, number];
  descripcion?: string;
  deviceBinding?: ModuleDeviceBinding | null;
  deviceBindingRequests?: ModuleDeviceBindingRequest[];
  deviceRuntimeSnapshot?: ModuleDeviceRuntimeSnapshot | null;
  remoteSupport?: ModuleRemoteSupport | null;
  submodulos?: ModuleSubmodule[];
  /** Last save (epoch ms); edits send it back as `expectedUpdatedAt`. */
  updatedAt?: number;
}

export type ModuleCreateValues = Omit<ModuleEntityOptions, "id">;

export type ModuleUpdateValues = Partial<ModuleCreateValues>;

export class ModuleEntity {
  public id: string;
  public nombre: string;
  public proyecto: string;
  public tipo: ModuleType;
  public estado: boolean;
  public identificador: string;
  public ip?: string;
  public mac?: string;
  public ubicacion?: string;
  public coordinates?: [number, number];
  public descripcion?: string;
  public deviceBinding?: ModuleDeviceBinding | null;
  public deviceBindingRequests?: ModuleDeviceBindingRequest[];
  public deviceRuntimeSnapshot?: ModuleDeviceRuntimeSnapshot | null;
  public remoteSupport?: ModuleRemoteSupport | null;
  public submodulos: ModuleSubmodule[];
  public updatedAt?: number;

  constructor(options: ModuleEntityOptions) {
    this.id = options.id;
    this.nombre = options.nombre;
    this.proyecto = options.proyecto;
    this.tipo = options.tipo;
    this.estado = options.estado;
    this.identificador = options.identificador;
    this.ip = options.ip;
    this.mac = options.mac;
    this.ubicacion = options.ubicacion;
    this.coordinates = options.coordinates;
    this.descripcion = options.descripcion;
    this.deviceBinding = options.deviceBinding ?? null;
    this.deviceBindingRequests = options.deviceBindingRequests ?? [];
    this.deviceRuntimeSnapshot = options.deviceRuntimeSnapshot ?? null;
    this.remoteSupport = options.remoteSupport ?? null;
    this.submodulos = options.submodulos ?? [];
    this.updatedAt = options.updatedAt;
  }

  get capabilities(): ModuleTypeCapabilities {
    return getModuleTypeCapabilities(this.tipo);
  }

  get requiresDeviceBinding(): boolean {
    return this.capabilities.requiresDeviceBinding;
  }

  get supportsRemoteSupport(): boolean {
    return this.capabilities.supportsRemoteSupport;
  }

  static fromObject(object: Record<string, unknown>): ModuleEntity {
    const id = object.id ?? (object._id ? String(object._id) : undefined);
    const tipo = parseModuleType(object.tipo);

    if (!id) throw CustomError.badRequest("Missing id");
    if (!object.nombre) throw CustomError.badRequest("Missing nombre");
    if (!object.proyecto) throw CustomError.badRequest("Missing proyecto");
    if (!tipo) throw CustomError.badRequest("Tipo inválido");
    if (!object.identificador)
      throw CustomError.badRequest("Missing identificador");

    return new ModuleEntity({
      id: String(id),
      nombre: String(object.nombre).trim(),
      proyecto: String(object.proyecto),
      tipo,
      estado: object.estado === undefined ? true : Boolean(object.estado),
      identificador: String(object.identificador).trim(),
      ip: String(object.ip ?? "").trim() || undefined,
      mac: String(object.mac ?? "").trim() || undefined,
      ubicacion: String(object.ubicacion ?? "").trim() || undefined,
      coordinates: parseCoordinates(object.coordinates),
      descripcion: String(object.descripcion ?? "").trim() || undefined,
      deviceBinding: parseDeviceBinding(object.deviceBinding),
      deviceBindingRequests: parseDeviceBindingRequests(
        object.deviceBindingRequests,
      ),
      deviceRuntimeSnapshot: parseDeviceRuntimeSnapshot(
        object.deviceRuntimeSnapshot,
      ),
      remoteSupport: parseRemoteSupport(object.remoteSupport),
      submodulos: parseSubmodules(object.submodulos),
      updatedAt: toEpochMs(object.updatedAt),
    });
  }
}

function parseDate(value: unknown): Date {
  const parsed =
    value instanceof Date
      ? value
      : typeof value === "number"
        ? new Date(value)
        : new Date(String(value ?? ""));

  return Number.isNaN(parsed.getTime()) ? new Date(0) : parsed;
}

function normalizeOptionalText(value: unknown): string | undefined {
  const normalized = String(value ?? "").trim();
  return normalized || undefined;
}

function parseDeviceBinding(value: unknown): ModuleDeviceBinding | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;

  const source = value as Record<string, unknown>;
  const fingerprint = String(source.fingerprint ?? "").trim();
  if (!fingerprint) return null;

  return {
    fingerprint,
    cpuSerial: normalizeOptionalText(source.cpuSerial),
    machineId: normalizeOptionalText(source.machineId),
    primaryMac: normalizeOptionalText(source.primaryMac),
    boundAt: parseDate(source.boundAt),
    lastSeenAt: parseDate(source.lastSeenAt),
  };
}

function parseDeviceBindingRequests(
  value: unknown,
): ModuleDeviceBindingRequest[] {
  if (!Array.isArray(value)) return [];

  return value
    .map((item): ModuleDeviceBindingRequest | null => {
      if (!item || typeof item !== "object" || Array.isArray(item)) return null;

      const source = item as Record<string, unknown>;
      const fingerprint = String(source.fingerprint ?? "").trim();
      const status = String(source.status ?? "")
        .trim()
        .toUpperCase();

      if (
        !fingerprint ||
        (status !== "PENDING" && status !== "APPROVED" && status !== "REJECTED")
      ) {
        return null;
      }

      return {
        fingerprint,
        cpuSerial: normalizeOptionalText(source.cpuSerial),
        machineId: normalizeOptionalText(source.machineId),
        primaryMac: normalizeOptionalText(source.primaryMac),
        ipAddress: normalizeOptionalText(source.ipAddress),
        locationLabel: normalizeOptionalText(source.locationLabel),
        status: status as ModuleDeviceBindingRequestStatus,
        requestedAt: parseDate(source.requestedAt),
        resolvedAt: source.resolvedAt
          ? parseDate(source.resolvedAt)
          : undefined,
        notes: normalizeOptionalText(source.notes),
      };
    })
    .filter((item): item is ModuleDeviceBindingRequest => item !== null);
}

function parseDeviceRuntimeSnapshot(
  value: unknown,
): ModuleDeviceRuntimeSnapshot | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;

  const source = value as Record<string, unknown>;

  return {
    fingerprint: normalizeOptionalText(source.fingerprint),
    socketId: normalizeOptionalText(source.socketId),
    ipAddress: normalizeOptionalText(source.ipAddress),
    locationLabel: normalizeOptionalText(source.locationLabel),
    connectionStatus: normalizeOptionalText(source.connectionStatus),
    heartbeatStatus: normalizeOptionalText(source.heartbeatStatus),
    isConnected: Boolean(source.isConnected),
    isAuthorized: Boolean(source.isAuthorized),
    connectedAt: source.connectedAt ? parseDate(source.connectedAt) : undefined,
    lastHeartbeatAt: source.lastHeartbeatAt
      ? parseDate(source.lastHeartbeatAt)
      : undefined,
    lastDisconnectAt: source.lastDisconnectAt
      ? parseDate(source.lastDisconnectAt)
      : undefined,
    message: normalizeOptionalText(source.message),
    sourceInstallationId: normalizeOptionalText(source.sourceInstallationId),
    syncedAt: source.syncedAt ? parseDate(source.syncedAt) : undefined,
  };
}

function parseRemoteSupport(value: unknown): ModuleRemoteSupport | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;

  const source = value as Record<string, unknown>;
  const provider = parseRemoteSupportProvider(source.provider);
  if (!provider) return null;

  return {
    provider,
    enabled: Boolean(source.enabled),
    deviceName: normalizeOptionalText(source.deviceName),
    deviceId: normalizeOptionalText(source.deviceId),
    groupId: normalizeOptionalText(source.groupId),
    baseUrl: normalizeOptionalText(source.baseUrl),
    supportUrl: normalizeOptionalText(source.supportUrl),
    desktopUrl: normalizeOptionalText(source.desktopUrl),
    terminalUrl: normalizeOptionalText(source.terminalUrl),
    linkedAt: source.linkedAt ? parseDate(source.linkedAt) : undefined,
    updatedAt: source.updatedAt ? parseDate(source.updatedAt) : undefined,
  };
}

function parseSubmodules(value: unknown): ModuleSubmodule[] {
  if (!Array.isArray(value)) return [];

  return value
    .map((item) => parseSubmodule(item))
    .filter((item): item is ModuleSubmodule => Boolean(item));
}

function parseSubmodule(value: unknown): ModuleSubmodule | null {
  if (!value || typeof value !== "object") return null;

  const source = value as Record<string, unknown>;
  const submoduloId = String(
    source.submoduloId ?? source.id ?? source._id ?? "",
  ).trim();
  const nombre = String(source.nombre ?? source.name ?? "").trim();
  const tipo = String(source.tipo ?? source.type ?? "OTHER")
    .trim()
    .toUpperCase();

  if (!submoduloId || !nombre) return null;

  return {
    submoduloId,
    nombre,
    tipo: MODULE_SUBMODULE_TYPES.includes(tipo as ModuleSubmoduleType)
      ? (tipo as ModuleSubmoduleType)
      : "OTHER",
    identificador: String(source.identificador ?? "").trim() || undefined,
    ip: String(source.ip ?? "").trim() || undefined,
    mac: String(source.mac ?? "").trim() || undefined,
    ubicacion: String(source.ubicacion ?? "").trim() || undefined,
    coordinates: parseCoordinates(source.coordinates),
    descripcion: String(source.descripcion ?? "").trim() || undefined,
    estado: source.estado === undefined ? true : Boolean(source.estado),
    updatedAt: toEpochMs(source.updatedAt),
  };
}

function parseCoordinates(value: unknown): [number, number] | undefined {
  if (!Array.isArray(value) || value.length !== 2) return undefined;
  const longitude = Number(value[0]);
  const latitude = Number(value[1]);
  if (!Number.isFinite(longitude) || !Number.isFinite(latitude))
    return undefined;
  return [longitude, latitude];
}
