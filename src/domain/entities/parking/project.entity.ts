import { CustomError } from "../../errors/custom.error";
import { toEpochMs } from "../../helpers/epoch-ms";
import { DEFAULT_TIME_ZONE, isValidTimeZone } from "./time-zone";
import {
    parseRemoteSupportProvider,
    RemoteSupportProvider,
} from "./remote-support.entity";

export type ProjectRemoteSupportProvider = RemoteSupportProvider;

export interface ProjectRemoteSupport {
    provider: ProjectRemoteSupportProvider;
    enabled: boolean;
    baseUrl?: string;
    groupId?: string;
}

export interface ProjectEntityOptions {
    id: string;
    nombre: string;
    coordinates: number[] | number[][];
    ciudad: string;
    direccion?: string;
    identificador: string;
    codigoProyecto?: string;
    serverIp?: string;
    serverMac?: string;
    localApiBaseUrl?: string;
    paymentProvider?: string;
    externalParkingId?: string;
    paymentProviderId?: string;
    remoteSupport?: ProjectRemoteSupport | null;
    img?: string;
    descripcion?: string;
    /** IANA zone; its days, hours and pension schedules are local to the parking. */
    zonaHoraria?: string;
    /** Parking spaces; null while not captured. */
    capacidad?: number | null;
    estado: boolean;
    /** Last save (epoch ms); edits send it back as `expectedUpdatedAt`. */
    updatedAt?: number;
}

export class ProjectEntity {
    public id: string;
    public nombre: string;
    public coordinates: number[] | number[][];
    public ciudad: string;
    public direccion?: string;
    public identificador: string;
    public codigoProyecto?: string;
    public serverIp?: string;
    public serverMac?: string;
    public localApiBaseUrl?: string;
    public paymentProvider?: string;
    public externalParkingId?: string;
    public paymentProviderId?: string;
    public remoteSupport?: ProjectRemoteSupport | null;
    public img?: string;
    public descripcion?: string;
    public zonaHoraria?: string;
    public capacidad?: number | null;
    public estado: boolean;
    public updatedAt?: number;

    constructor(options: ProjectEntityOptions) {
        const { id, nombre, coordinates, ciudad, direccion, identificador, codigoProyecto, serverIp, serverMac, localApiBaseUrl, paymentProvider, externalParkingId, paymentProviderId, remoteSupport, img, descripcion, zonaHoraria, capacidad, estado, updatedAt } =
            options;

        this.id = id;
        this.nombre = nombre;
        this.coordinates = coordinates;
        this.ciudad = ciudad;
        this.direccion = direccion;
        this.identificador = identificador;
        this.codigoProyecto = codigoProyecto;
        this.serverIp = serverIp;
        this.serverMac = serverMac;
        this.localApiBaseUrl = localApiBaseUrl;
        this.paymentProvider = paymentProvider;
        this.externalParkingId = externalParkingId;
        this.paymentProviderId = paymentProviderId;
        this.remoteSupport = remoteSupport;
        this.img = img;
        this.descripcion = descripcion;
        this.zonaHoraria = zonaHoraria ?? DEFAULT_TIME_ZONE;
        this.capacidad = capacidad ?? null;
        this.estado = estado;
        this.updatedAt = updatedAt;
    }

    static fromObject(object: { [key: string]: unknown }): ProjectEntity {
        const { _id, id, nombre, coordinates, ciudad, direccion, identificador, codigoProyecto, serverIp, serverMac, localApiBaseUrl, paymentProvider, externalParkingId, paymentProviderId, remoteSupport, img, descripcion, zonaHoraria, capacidad, estado, updatedAt } =
            object;

        const proyectoId = id || (_id ? String(_id) : undefined);

        if (!proyectoId) throw CustomError.badRequest("Missing id");
        if (!nombre) throw CustomError.badRequest("Missing nombre");
        if (!Array.isArray(coordinates)) throw CustomError.badRequest("Missing coordinates");
        if (!ciudad) throw CustomError.badRequest("Missing ciudad");
        if (!identificador) throw CustomError.badRequest("Missing identificador");
        if (estado === undefined || estado === null) {
            throw CustomError.badRequest("Missing estado");
        }

        return new ProjectEntity({
            id: String(proyectoId),
            nombre: String(nombre).trim(),
            coordinates: ProjectEntity.parseCoordinates(coordinates),
            ciudad: String(ciudad).trim(),
            direccion:
                typeof direccion === "string" && direccion.trim().length > 0
                    ? direccion.trim()
                    : undefined,
            identificador: String(identificador).trim(),
            codigoProyecto:
                typeof codigoProyecto === "string" && codigoProyecto.trim().length > 0
                    ? codigoProyecto.trim()
                    : undefined,
            serverIp:
                typeof serverIp === "string" && serverIp.trim().length > 0
                    ? serverIp.trim()
                    : undefined,
            serverMac:
                typeof serverMac === "string" && serverMac.trim().length > 0
                    ? serverMac.trim().toUpperCase()
                    : undefined,
            localApiBaseUrl:
                typeof localApiBaseUrl === "string" && localApiBaseUrl.trim().length > 0
                    ? localApiBaseUrl.trim()
                    : undefined,
            paymentProvider: typeof paymentProvider === "string" && paymentProvider.trim() ? paymentProvider.trim().toUpperCase() : undefined,
            externalParkingId: typeof externalParkingId === "string" && externalParkingId.trim() ? externalParkingId.trim() : undefined,
            paymentProviderId: typeof paymentProviderId === "string" && paymentProviderId.trim() ? paymentProviderId.trim() : undefined,
            remoteSupport: ProjectEntity.parseRemoteSupport(remoteSupport),
            img: typeof img === "string" ? img : undefined,
            descripcion: typeof descripcion === "string" ? descripcion : undefined,
            zonaHoraria: isValidTimeZone(zonaHoraria) ? zonaHoraria : DEFAULT_TIME_ZONE,
            capacidad: typeof capacidad === "number" && Number.isInteger(capacidad) && capacidad > 0 ? capacidad : null,
            estado: Boolean(estado),
            updatedAt: toEpochMs(updatedAt),
        });
    }

    private static parseRemoteSupport(value: unknown): ProjectRemoteSupport | null {
        if (!value || typeof value !== "object" || Array.isArray(value)) return null;

        const source = value as Record<string, unknown>;
        const provider = parseRemoteSupportProvider(source.provider);
        const baseUrl = typeof source.baseUrl === "string" ? source.baseUrl.trim() : "";
        const groupId = typeof source.groupId === "string" ? source.groupId.trim() : "";
        const enabled = Boolean(source.enabled) || baseUrl.length > 0 || groupId.length > 0;

        if (!provider) return null;
        if (!enabled && !baseUrl) return null;

        return {
            provider,
            enabled,
            baseUrl: baseUrl || undefined,
            groupId: groupId || undefined,
        };
    }

    private static parseCoordinates(value: unknown[]): number[] | number[][] {
        if (
            value.length >= 2 &&
            !Array.isArray(value[0]) &&
            Number.isFinite(Number(value[0])) &&
            Number.isFinite(Number(value[1]))
        ) {
            return [Number(value[0]), Number(value[1])];
        }

        const points = value
            .map((item) =>
                Array.isArray(item) && item.length >= 2
                    ? [Number(item[0]), Number(item[1])]
                    : null,
            )
            .filter((item): item is number[] => Boolean(item))
            .filter((item) => Number.isFinite(item[0]) && Number.isFinite(item[1]));

        if (!points.length) {
            throw CustomError.badRequest("Coordenadas inválidas");
        }

        return points;
    }
}
