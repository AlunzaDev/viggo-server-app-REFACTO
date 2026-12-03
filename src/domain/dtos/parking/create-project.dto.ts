import { projectHttpFields, projectMultipartFields } from "./project-http-fields";
import { randomUUID } from "node:crypto";
import { parseCapacity } from "../../entities/parking/capacity";
import { DEFAULT_TIME_ZONE, isValidTimeZone } from "../../entities/parking/time-zone";
import { z } from "../shared/zod";
import { nonEmptyText, optionalBoolean } from "./parking-fields";
import { normalizeProjectCoordinates, normalizeProjectRemoteSupport, timeZone, TIME_ZONE_ERROR } from "./project-fields";

export const CreateProjectSchema = z.object({
  nombre: nonEmptyText,
  coordinates: z.unknown().optional().transform(normalizeProjectCoordinates),
  ciudad: nonEmptyText,
  identificador: nonEmptyText,
  direccion: nonEmptyText,
  serverIp: nonEmptyText,
  serverMac: nonEmptyText.transform((value) => value?.toUpperCase()),
  localApiBaseUrl: nonEmptyText,
  paymentProvider: nonEmptyText.transform((value) => value?.toUpperCase()),
  externalParkingId: nonEmptyText,
  paymentProviderId: nonEmptyText,
  remoteSupport: z.unknown().optional().transform(normalizeProjectRemoteSupport),
  img: nonEmptyText,
  descripcion: nonEmptyText,
  estado: optionalBoolean,
  zonaHoraria: timeZone,
  capacidad: z.unknown().optional(),
}, { error: "'nombre' es requerido" }).transform((body, ctx) => {
  if (body.externalParkingId && !body.paymentProviderId) {
    ctx.addIssue({ code: "custom", path: ["paymentProviderId"], message: "'paymentProviderId' es requerido cuando se captura 'externalParkingId'" });
    return z.NEVER;
  }
  if (!body.nombre) {
    ctx.addIssue({ code: "custom", path: ["nombre"], message: "'nombre' es requerido" });
    return z.NEVER;
  }
  if (!body.descripcion) {
    ctx.addIssue({ code: "custom", path: ["descripcion"], message: "'descripcion' es requerido" });
    return z.NEVER;
  }
  const zonaHoraria = body.zonaHoraria ?? DEFAULT_TIME_ZONE;
  if (!isValidTimeZone(zonaHoraria)) {
    ctx.addIssue({ code: "custom", path: ["zonaHoraria"], message: TIME_ZONE_ERROR });
    return z.NEVER;
  }
  const [error, capacidad] = parseCapacity(body.capacidad);
  if (error) {
    ctx.addIssue({ code: "custom", path: ["capacidad"], message: error });
    return z.NEVER;
  }
  const remoteSupport = body.remoteSupport;
  return {
    nombre: body.nombre,
    coordinates: body.coordinates ?? [0, 0],
    ciudad: body.ciudad ?? "Sin especificar",
    identificador: body.identificador ?? `VIGGO-${randomUUID().toUpperCase()}`,
    direccion: body.direccion,
    serverIp: body.serverIp,
    serverMac: body.serverMac,
    localApiBaseUrl: body.localApiBaseUrl,
    paymentProvider: body.paymentProvider,
    externalParkingId: body.externalParkingId,
    paymentProviderId: body.paymentProviderId,
    remoteSupport: remoteSupport && (remoteSupport.enabled || remoteSupport.baseUrl) ? remoteSupport : undefined,
    img: body.img,
    descripcion: body.descripcion,
    estado: body.estado ?? true,
    zonaHoraria,
    capacidad: capacidad ?? null,
  };
});

export type CreateProjectDto = z.infer<typeof CreateProjectSchema>;

export const CreateProjectInputSchema = z.object({
  ...projectHttpFields,
  nombre: z.string().trim().min(1),
  descripcion: z.string().trim().min(1),
}).refine((body) => CreateProjectSchema.safeParse(body).success)
  .meta({ id: "CreateProjectInput" });

export const CreateProjectMultipartSchema = z.object({
  ...CreateProjectInputSchema.shape,
  ...projectMultipartFields,
}).refine((body) => CreateProjectSchema.safeParse(body).success)
  .meta({ id: "CreateProjectMultipartInput" });
