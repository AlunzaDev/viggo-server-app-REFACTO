import { moduleHttpFields, submoduleTypeInput } from "./module-http-fields";
import { MODULO_SUBMODULO_TIPOS, type ModuloSubmoduloTipo } from "../../entities/parking/modulo.entity";
import { z, requiredText } from "../shared/zod";
import { trimmedText, optionalBoolean, moduleCoordinates } from "./parking-fields";

const submoduleFields = z.object({
  nombre: requiredText("'nombre' es requerido"),
  tipo: z.unknown().optional().transform((value, ctx) => {
    const tipo = typeof value === "string" ? value.trim().toUpperCase() : "";
    if (!tipo || !MODULO_SUBMODULO_TIPOS.includes(tipo as ModuloSubmoduloTipo)) {
      ctx.addIssue({ code: "custom", message: !tipo ? "'tipo' es requerido" : `'tipo' debe ser uno de: ${MODULO_SUBMODULO_TIPOS.join(", ")}` });
      return z.NEVER;
    }
    return tipo as ModuloSubmoduloTipo;
  }),
  submoduloId: trimmedText.optional(),
  identificador: trimmedText.optional(),
  ip: trimmedText.optional(),
  mac: trimmedText.optional(),
  ubicacion: trimmedText.optional(),
  coordinates: moduleCoordinates.optional(),
  descripcion: trimmedText.optional(),
  estado: optionalBoolean.optional(),
}, { error: "'nombre' es requerido" });

export const ModuleSubmoduleSchema = submoduleFields.transform((body): z.infer<typeof submoduleFields> => ({
  submoduloId: body.submoduloId,
  nombre: body.nombre,
  tipo: body.tipo,
  identificador: body.identificador,
  ip: body.ip,
  mac: body.mac,
  ubicacion: body.ubicacion,
  coordinates: body.coordinates,
  descripcion: body.descripcion,
  estado: body.estado,
}));

export type ModuleSubmoduleDto = z.infer<typeof ModuleSubmoduleSchema>;

export const ModuleSubmoduleInputSchema = z.object({
  ...moduleHttpFields,
  nombre: z.string().trim().min(1),
  tipo: submoduleTypeInput,
  submoduloId: z.string().optional(),
}).refine((body) => ModuleSubmoduleSchema.safeParse(body).success)
  .meta({ id: "ModuleSubmoduleInput" });
