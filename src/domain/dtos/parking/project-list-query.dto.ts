import { z } from "../shared/zod";
import { trimmedText } from "./parking-fields";

export const ProjectListQuerySchema = z.object({
  estado: z.unknown().optional().transform((input, ctx) => {
    if (input === undefined) return undefined;
    const value = typeof input === "boolean" ? String(input) : typeof input === "string" ? input.trim().toLowerCase() : "";
    if (["true", "1", "yes", "on"].includes(value)) return true;
    if (["false", "0", "no", "off"].includes(value)) return false;
    ctx.addIssue({ code: "custom", message: "'estado' debe ser boolean" });
    return z.NEVER;
  }),
  ciudad: trimmedText.transform((value) => value ?? ""),
  search: trimmedText.transform((value) => value ?? ""),
  page: z.unknown().optional(),
  limit: z.unknown().optional(),
  from: z.unknown().optional(),
  to: z.unknown().optional(),
}).transform((query) => ({ ...query, estado: query.estado }));

export type ProjectListQueryDto = z.infer<typeof ProjectListQuerySchema>;

export const ProjectListQueryInputSchema = z.object({
  estado: z.string().optional().meta({ description: "true/false, 1/0, yes/no u on/off." }),
  ciudad: z.string().optional(),
  search: z.string().optional(),
  page: z.number().int().min(1).max(500).optional(),
  limit: z.number().int().min(1).max(100).optional(),
  from: z.string().optional().meta({ description: "Epoch en milisegundos o fecha YYYY-MM-DD." }),
  to: z.string().optional().meta({ description: "Epoch en milisegundos o fecha YYYY-MM-DD." }),
}).refine((query) => ProjectListQuerySchema.safeParse(query).success).meta({ id: "ProjectListQueryInput" });
