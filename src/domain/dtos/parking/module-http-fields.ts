import { z } from "../shared/zod";
import { MODULE_TYPES, parseModuleType } from "../../entities/parking/module-type.entity";
import { MODULE_SUBMODULE_TYPES } from "../../entities/parking/module.entity";
import { parseRemoteSupportProvider } from "../../entities/parking/remote-support.entity";

export const moduleTypeInput = z.string().refine((value) => parseModuleType(value) !== null)
  .meta({ description: `Tipo de módulo: ${MODULE_TYPES.join(", ")}. Admite espacios y diferencias de mayúsculas.` });
export const submoduleTypeInput = z.string().refine((value) =>
  MODULE_SUBMODULE_TYPES.some((type) => type === value.trim().toUpperCase()))
  .meta({ description: `Tipo de submódulo: ${MODULE_SUBMODULE_TYPES.join(", ")}.` });
const text = z.string().optional();
const coordinate = z.union([z.number(), z.string().refine((value) => Number.isFinite(Number(value)))]);
export const moduleHttpFields = {
  identificador: text,
  ip: text,
  mac: text,
  ubicacion: text,
  coordinates: z.array(coordinate).length(2).optional(),
  descripcion: text,
  estado: z.boolean().optional(),
};
const remoteSupport = z.object({
  provider: z.string().refine((value) => parseRemoteSupportProvider(value) !== null).optional(),
  enabled: z.boolean().optional(),
  deviceName: text,
  deviceId: text,
  groupId: text,
  baseUrl: text,
  supportUrl: text,
  desktopUrl: text,
  terminalUrl: text,
  linkedAt: text,
  updatedAt: text,
});
export const moduleRemoteSupportInput = remoteSupport.nullable().optional();
