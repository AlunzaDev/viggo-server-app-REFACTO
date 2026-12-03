import { z } from "../shared/zod";
import { MAX_CAPACITY, parseCapacity } from "../../entities/parking/capacity";
import { isValidTimeZone } from "../../entities/parking/time-zone";
import { REMOTE_SUPPORT_PROVIDERS } from "../../entities/parking/remote-support.entity";

const text = z.string().optional();
const coordinate = z.union([z.number(), z.string()]);
const coordinates = z.union([z.array(coordinate), z.array(z.array(coordinate)), z.string()]);
const booleanText = z.string().regex(/^\s*(true|false|1|0|yes|no|on)\s*$/i);
const remoteSupport = z.object({
  provider: z.enum(REMOTE_SUPPORT_PROVIDERS).optional(),
  enabled: z.boolean().optional(),
  baseUrl: text,
  groupId: text,
});
const capacity = z.union([
  z.number().int().min(1).max(MAX_CAPACITY),
  z.string().regex(/^\s*\d+\s*$/).refine((value) => !parseCapacity(value)[0]),
  z.literal(""),
  z.null(),
]);

export const projectHttpFields = {
  nombre: text,
  descripcion: text,
  coordinates: coordinates.optional(),
  ciudad: text,
  direccion: text,
  identificador: text,
  serverIp: text,
  serverMac: text,
  localApiBaseUrl: text,
  paymentProvider: text,
  externalParkingId: text,
  paymentProviderId: text,
  remoteSupport: z.union([remoteSupport, z.string(), z.null()]).optional(),
  img: text,
  estado: z.union([z.boolean(), booleanText]).optional(),
  zonaHoraria: z.string().refine((value) => !value.trim() || isValidTimeZone(value.trim())).optional(),
  capacidad: capacity.optional(),
};

export const projectMultipartFields = {
  coordinates: z.string().optional().meta({ description: "Arreglo JSON de coordenadas o polígono." }),
  remoteSupport: z.string().optional().meta({ description: "Objeto JSON de soporte remoto." }),
  estado: booleanText.optional(),
  capacidad: z.string().refine((value) => !parseCapacity(value)[0]).optional()
    .meta({ description: "Entero positivo hasta 100000; vacío para limpiar." }),
  image: z.string().optional().meta({ format: "binary", description: "Una imagen de hasta 1500000 bytes." }),
};
