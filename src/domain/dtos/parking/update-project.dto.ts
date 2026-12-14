import { projectHttpFields, projectMultipartFields } from "./project-http-fields";
import { expectedUpdatedAt, expectedUpdatedAtInput, z } from "../shared/zod";
import { trimmedText, nonEmptyText, optionalBoolean } from "./parking-fields";
import { normalizeProjectCoordinates, normalizeProjectRemoteSupport, validTimeZone, capacity } from "./project-fields";

export const UpdateProjectSchema = z.object({
  zonaHoraria: validTimeZone,
  capacidad: capacity,
  nombre: trimmedText,
  coordinates: z.unknown().optional().transform(normalizeProjectCoordinates),
  ciudad: trimmedText,
  direccion: trimmedText,
  identificador: trimmedText,
  serverIp: trimmedText,
  serverMac: trimmedText.transform((value) => value?.toUpperCase()),
  localApiBaseUrl: trimmedText,
  paymentProvider: trimmedText.transform((value) => value?.toUpperCase()),
  externalParkingId: trimmedText,
  paymentProviderId: nonEmptyText,
  remoteSupport: z.unknown().optional().transform(normalizeProjectRemoteSupport),
  img: trimmedText,
  descripcion: trimmedText,
  estado: optionalBoolean,
  expectedUpdatedAt,
}, { error: "Datos inválidos" }).transform((body) => ({
  nombre: body.nombre,
  coordinates: body.coordinates,
  ciudad: body.ciudad,
  direccion: body.direccion,
  identificador: body.identificador,
  serverIp: body.serverIp,
  serverMac: body.serverMac,
  localApiBaseUrl: body.localApiBaseUrl,
  paymentProvider: body.paymentProvider,
  externalParkingId: body.externalParkingId,
  paymentProviderId: body.paymentProviderId,
  remoteSupport: body.remoteSupport,
  img: body.img,
  descripcion: body.descripcion,
  estado: body.estado,
  zonaHoraria: body.zonaHoraria,
  capacidad: body.capacidad,
  expectedUpdatedAt: body.expectedUpdatedAt,
}));

export type UpdateProjectDto = z.infer<typeof UpdateProjectSchema>;

export const UpdateProjectInputSchema = z.object({
  ...projectHttpFields,
  clearImage: z.union([z.boolean(), z.string()]).optional(),
  expectedUpdatedAt: expectedUpdatedAtInput,
}).refine((body) => UpdateProjectSchema.safeParse(body).success).meta({ id: "UpdateProjectInput" });

export const UpdateProjectMultipartSchema = z.object({
  ...UpdateProjectInputSchema.shape,
  ...projectMultipartFields,
  clearImage: z.string().optional(),
}).refine((body) => UpdateProjectSchema.safeParse(body).success).meta({ id: "UpdateProjectMultipartInput" });
