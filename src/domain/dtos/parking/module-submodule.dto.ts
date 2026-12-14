import { moduleHttpFields, submoduleTypeInput } from "./module-http-fields";
import { MODULE_SUBMODULE_TYPES, type ModuleSubmoduleType } from "../../entities/parking/module.entity";
import { expectedUpdatedAt, expectedUpdatedAtInput, z, requiredText } from "../shared/zod";
import { trimmedText, optionalBoolean, moduleCoordinates } from "./parking-fields";

const submoduleFields = z.object({
  nombre: requiredText("'nombre' es requerido"),
  tipo: z.unknown().optional().transform((value, ctx) => {
    const tipo = typeof value === "string" ? value.trim().toUpperCase() : "";
    if (!tipo || !MODULE_SUBMODULE_TYPES.includes(tipo as ModuleSubmoduleType)) {
      ctx.addIssue({ code: "custom", message: !tipo ? "'tipo' es requerido" : `'tipo' debe ser uno de: ${MODULE_SUBMODULE_TYPES.join(", ")}` });
      return z.NEVER;
    }
    return tipo as ModuleSubmoduleType;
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

export const UpdateModuleSubmoduleSchema = submoduleFields.extend({ expectedUpdatedAt })
  .transform(({ expectedUpdatedAt: expected, ...body }) => ({ ...ModuleSubmoduleSchema.parse(body), expectedUpdatedAt: expected }));

export type UpdateModuleSubmoduleDto = z.infer<typeof UpdateModuleSubmoduleSchema>;

export const UpdateModuleSubmoduleInputSchema = z.object({
  ...moduleHttpFields,
  nombre: z.string().trim().min(1),
  tipo: submoduleTypeInput,
  submoduloId: z.string().optional(),
  expectedUpdatedAt: expectedUpdatedAtInput,
}).refine((body) => UpdateModuleSubmoduleSchema.safeParse(body).success)
  .meta({ id: "UpdateModuleSubmoduleInput" });
