import { MODULO_TIPOS, parseModuloTipo } from "../../entities/parking/module-type.entity";
import type { ModuloSubmodulo } from "../../entities/parking/modulo.entity";
import { z, requiredText } from "../shared/zod";
import { nonEmptyText, optionalBoolean, moduleCoordinates, moduleRemoteSupport } from "./parking-fields";

export const CreateModuleSchema = z.object({
  nombre: requiredText("'nombre' es requerido"),
  proyecto: requiredText("'proyecto' es requerido"),
  tipo: z.unknown().optional().transform((value, ctx) => {
    const tipo = parseModuloTipo(value);
    if (!value || !tipo) {
      ctx.addIssue({ code: "custom", message: !value ? "'tipo' es requerido" : `'tipo' debe ser uno de: ${MODULO_TIPOS.join(", ")}` });
      return z.NEVER;
    }
    return tipo;
  }),
  identificador: requiredText("'identificador' es requerido"),
  estado: optionalBoolean.transform((value) => value ?? true),
  ip: nonEmptyText,
  mac: nonEmptyText,
  ubicacion: nonEmptyText,
  coordinates: moduleCoordinates,
  descripcion: nonEmptyText,
  remoteSupport: moduleRemoteSupport,
}, { error: "'nombre' es requerido" }).transform((body) => ({
  ...body,
  ip: body.ip,
  mac: body.mac,
  ubicacion: body.ubicacion,
  coordinates: body.coordinates,
  descripcion: body.descripcion,
  remoteSupport: body.remoteSupport,
  submodulos: [] as ModuloSubmodulo[],
}));

export type CreateModuleDto = z.infer<typeof CreateModuleSchema>;
