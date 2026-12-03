import { parseModuleType, type ModuleType } from "../../entities/parking/module-type.entity";
import { z } from "../shared/zod";
import { trimmedText } from "./parking-fields";

export const ModuleListQuerySchema = z.object({
  proyecto: trimmedText,
  tipos: z.unknown().optional(),
  tipo: z.unknown().optional(),
  estado: z.unknown().optional(),
  search: trimmedText.transform((value) => value ?? ""),
  page: z.unknown().optional(),
  limit: z.unknown().optional(),
  from: z.unknown().optional(),
  to: z.unknown().optional(),
}).transform((query, ctx) => {
  const rawTipos = query.tipos ?? query.tipo;
  const values = rawTipos === undefined ? [] : Array.isArray(rawTipos) ? rawTipos : String(rawTipos).split(",").map((item) => item.trim()).filter(Boolean);
  const tipos = values.map(parseModuleType);
  if (tipos.some((tipo) => tipo === null)) {
    ctx.addIssue({ code: "custom", path: ["tipo"], message: "'tipo' no es valido" });
    return z.NEVER;
  }
  let estado: boolean | undefined;
  if (query.estado !== undefined) {
    const normalized = typeof query.estado === "boolean" ? String(query.estado) : String(query.estado).trim().toLowerCase();
    if (normalized !== "true" && normalized !== "false") {
      ctx.addIssue({ code: "custom", path: ["estado"], message: "'estado' debe ser boolean" });
      return z.NEVER;
    }
    estado = normalized === "true";
  }
  return { proyecto: query.proyecto, tipos: tipos.filter((tipo): tipo is ModuleType => Boolean(tipo)), estado, search: query.search,
    ...(query.page !== undefined ? { page: query.page } : {}),
    ...(query.limit !== undefined ? { limit: query.limit } : {}),
    ...(query.from !== undefined ? { from: query.from } : {}),
    ...(query.to !== undefined ? { to: query.to } : {}),
  };
});

export type ModuleListQueryDto = z.infer<typeof ModuleListQuerySchema>;

const moduleTypeFilter = z.union([z.string(), z.array(z.string())]);
export const ModuleListQueryInputSchema = z.object({
  proyecto: z.string().optional(),
  tipos: moduleTypeFilter.optional().meta({ description: "Tipos separados por comas o parámetros repetidos. Tiene prioridad sobre tipo." }),
  tipo: moduleTypeFilter.optional().meta({ description: "Alias de tipos cuando tipos no está presente." }),
  estado: z.string().regex(/^\s*(true|false)\s*$/i).optional(),
  search: z.string().optional(),
  page: z.number().int().min(1).max(500).optional(),
  limit: z.number().int().min(1).max(100).optional(),
  from: z.string().optional().meta({ description: "Epoch en milisegundos o fecha YYYY-MM-DD." }),
  to: z.string().optional().meta({ description: "Epoch en milisegundos o fecha YYYY-MM-DD." }),
}).refine((query) => ModuleListQuerySchema.safeParse(query).success)
  .meta({ id: "ModuleListQueryInput" });
