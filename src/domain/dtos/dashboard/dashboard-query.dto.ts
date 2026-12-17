import { z } from "../shared/zod";
import { isUuid } from "../../helpers/uuid";

const MAX_RANGE_MS = 366 * 86_400_000;
const MAX_PROJECTS = 50;

export const DashboardQuerySchema = z.object({
  from: z.unknown().optional(),
  to: z.unknown().optional(),
  projectIds: z.unknown().optional(),
}).transform((body, ctx) => {
    const from = Number(body.from), to = Number(body.to);
    if (!Number.isFinite(from) || !Number.isFinite(to) || from < 0 || to <= from || to - from > MAX_RANGE_MS || !Number.isFinite(new Date(to).getTime())) {
      { ctx.addIssue({ code: "custom", message: "Selecciona un período válido de hasta 366 días" }); return z.NEVER; }
    }
    const selected = String(body.projectIds ?? "");
    const projectIds = [...new Set(selected.split(",").map((project) => project.trim()).filter(Boolean))];
    if (projectIds.length === 0 || (projectIds.length === 1 && projectIds[0] === "all")) {
      return { from, to, projectIds: null };
    }
    if (projectIds.some((project) => !isUuid(project))) {
      ctx.addIssue({ code: "custom", message: "Proyecto inválido" });
      return z.NEVER;
    }
    if (projectIds.length > MAX_PROJECTS) {
      ctx.addIssue({ code: "custom", message: "Máximo 50 proyectos" });
      return z.NEVER;
    }
    return { from, to, projectIds };
});

export type DashboardQueryDto = z.infer<typeof DashboardQuerySchema>;
