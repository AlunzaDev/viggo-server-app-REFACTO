import type { ModuleRemoteSupport } from "../../entities/parking/module.entity";
import { parseRemoteSupportProvider } from "../../entities/parking/remote-support.entity";
import { z } from "../shared/zod";

export const trimmedText = z.unknown().optional().transform((value) => typeof value === "string" ? value.trim() : undefined);
export const nonEmptyText = trimmedText.transform((value) => value || undefined);
export const optionalBoolean = z.unknown().optional().transform((value) => typeof value === "boolean" ? value : undefined);

function parseModuleCoordinates(value: unknown): [number, number] | undefined {
    if (!Array.isArray(value) || value.length !== 2) return undefined;
    const longitude = Number(value[0]);
    const latitude = Number(value[1]);
    if (!Number.isFinite(longitude) || !Number.isFinite(latitude)) return undefined;
    return [longitude, latitude];
}

function parseModuleRemoteSupport(value: unknown): ModuleRemoteSupport | null | undefined {
    if (value === undefined) return undefined;
    if (value === null) return null;
    if (!value || typeof value !== "object" || Array.isArray(value)) return null;

    const source = value as Record<string, unknown>;
    const provider = parseRemoteSupportProvider(source.provider);
    if (!provider) return null;

    return {
        provider,
        enabled: Boolean(source.enabled),
        deviceName: optionalText(source.deviceName),
        deviceId: optionalText(source.deviceId),
        groupId: optionalText(source.groupId),
        baseUrl: optionalText(source.baseUrl),
        supportUrl: optionalText(source.supportUrl),
        desktopUrl: optionalText(source.desktopUrl),
        terminalUrl: optionalText(source.terminalUrl),
        linkedAt: parseDate(source.linkedAt),
        updatedAt: parseDate(source.updatedAt) ?? new Date(),
    };
}

function optionalText(value: unknown): string | undefined {
    const text = String(value ?? "").trim();
    return text || undefined;
}

function parseDate(value: unknown): Date | undefined {
    if (value === undefined || value === null || value === "") return undefined;
    const date = value instanceof Date ? value : new Date(String(value));
    return Number.isNaN(date.getTime()) ? undefined : date;
}

export const moduleCoordinates = z.unknown().optional().transform(parseModuleCoordinates);
export const moduleRemoteSupport = z.unknown().optional().transform(parseModuleRemoteSupport);
