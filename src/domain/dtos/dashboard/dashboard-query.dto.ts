import { z } from "../shared/zod";
import { isUuid } from "../../helpers/uuid";

const MAX_RANGE_MS = 366 * 86_400_000;


export const DashboardQuerySchema = z.object({
  from: z.unknown().optional(),
  to: z.unknown().optional(),
  projectId: z.unknown().optional(),
}).transform((body, ctx) => {
    const from = Number(body.from), to = Number(body.to);
    if (!Number.isFinite(from) || !Number.isFinite(to) || from < 0 || to <= from || to - from > MAX_RANGE_MS || !Number.isFinite(new Date(to).getTime())) {
      { ctx.addIssue({ code: "custom", message: "Selecciona un período válido de hasta 366 días" }); return z.NEVER; }
    }
    const selected = String(body.projectId ?? "all");
    if (selected !== "all" && !isUuid(selected)) { ctx.addIssue({ code: "custom", message: "Proyecto inválido" }); return z.NEVER; }
    return { from, to, projectId: selected === "all" ? null : selected };

});

export type DashboardQueryDto = z.infer<typeof DashboardQuerySchema>;
