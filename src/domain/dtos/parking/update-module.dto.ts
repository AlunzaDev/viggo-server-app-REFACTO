import { moduleHttpFields, moduleRemoteSupportInput, moduleTypeInput } from "./module-http-fields";
import { MODULE_TYPES, parseModuleType } from "../../entities/parking/module-type.entity";
import { expectedUpdatedAt, expectedUpdatedAtInput, z } from "../shared/zod";
import { trimmedText, optionalBoolean, moduleCoordinates, moduleRemoteSupport } from "./parking-fields";

export const UpdateModuleSchema = z.object({
  tipo: z.unknown().optional().transform((value, ctx) => {
    if (value === undefined) return undefined;
    const tipo = parseModuleType(value);
    if (!tipo) {
      ctx.addIssue({ code: "custom", message: `'tipo' debe ser uno de: ${MODULE_TYPES.join(", ")}` });
      return z.NEVER;
    }
    return tipo;
  }),
  nombre: trimmedText,
  proyecto: trimmedText,
  identificador: trimmedText,
  estado: optionalBoolean,
  ip: trimmedText,
  mac: trimmedText,
  ubicacion: trimmedText,
  coordinates: moduleCoordinates,
  descripcion: trimmedText,
  remoteSupport: moduleRemoteSupport,
  expectedUpdatedAt,
}, { error: "Datos inválidos" }).transform((body) => ({
  nombre: body.nombre,
  proyecto: body.proyecto,
  tipo: body.tipo,
  identificador: body.identificador,
  estado: body.estado,
  ip: body.ip,
  mac: body.mac,
  ubicacion: body.ubicacion,
  coordinates: body.coordinates,
  descripcion: body.descripcion,
  remoteSupport: body.remoteSupport,
  expectedUpdatedAt: body.expectedUpdatedAt,
}));

export type UpdateModuleDto = z.infer<typeof UpdateModuleSchema>;

export const UpdateModuleInputSchema = z.object({
  ...moduleHttpFields,
  nombre: z.string().optional(),
  proyecto: z.string().optional(),
  tipo: moduleTypeInput.optional(),
  remoteSupport: moduleRemoteSupportInput,
  expectedUpdatedAt: expectedUpdatedAtInput,
}).refine((body) => UpdateModuleSchema.safeParse(body).success)
  .meta({ id: "UpdateModuleInput" });
