import { parseRemoteSupportProvider } from "../../entities/parking/remote-support.entity";
import { parseCapacity } from "../../entities/parking/capacity";
import { isValidTimeZone } from "../../entities/parking/time-zone";
import { z } from "../shared/zod";

export const TIME_ZONE_ERROR = "'zonaHoraria' debe ser una zona horaria valida (por ejemplo America/Tijuana)";
export const timeZone = z.unknown().optional().transform((value) => typeof value === "string" && value.trim() ? value.trim() : undefined);
export const validTimeZone = timeZone.refine((value) => value === undefined || isValidTimeZone(value), TIME_ZONE_ERROR);
export const capacity = z.unknown().optional().transform((value, ctx) => {
  const [error, parsed] = parseCapacity(value);
  if (error) {
    ctx.addIssue({ code: "custom", message: error });
    return z.NEVER;
  }
  return parsed;
});

export function normalizeProjectRemoteSupport(value: unknown) {
    if (!value || typeof value !== "object" || Array.isArray(value)) return undefined;

    const source = value as Record<string, unknown>;
    const provider = parseRemoteSupportProvider(source.provider);
    const baseUrl = typeof source.baseUrl === "string" ? source.baseUrl.trim() : "";
    const groupId = typeof source.groupId === "string" ? source.groupId.trim() : "";
    const enabled = Boolean(source.enabled) || baseUrl.length > 0 || groupId.length > 0;

    if (!provider) return undefined;

    return {
        provider,
        enabled,
        baseUrl: baseUrl || undefined,
        groupId: groupId || undefined,
        updatedAt: new Date(),
    };
}

export function normalizeProjectCoordinates(value: unknown): number[] | number[][] | undefined {
    if (!Array.isArray(value)) return undefined;

    if (
        value.length >= 2 &&
        !Array.isArray(value[0]) &&
        Number.isFinite(Number(value[0])) &&
        Number.isFinite(Number(value[1]))
    ) {
        return [Number(value[0]), Number(value[1])];
    }

    const points = value
        .map((point) =>
            Array.isArray(point) && point.length >= 2
                ? [Number(point[0]), Number(point[1])]
                : null,
        )
        .filter((point): point is number[] => Boolean(point))
        .filter((point) => Number.isFinite(point[0]) && Number.isFinite(point[1]));

    return points.length ? points : undefined;
}

