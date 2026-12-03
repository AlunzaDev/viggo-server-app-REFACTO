import { z } from "../shared/zod";

export const CreatePensionSchema = z.object({
  proyecto: z.unknown().optional(),
  nombre: z.unknown().optional(),
  validez: z.unknown().optional(),
  precio: z.unknown().optional(),
  estado: z.unknown().optional(),
  descripcion: z.unknown().optional(),
}).transform((body, ctx) => {
        const proyecto = typeof body.proyecto === "string" ? body.proyecto.trim() : "";
        const nombre = typeof body.nombre === "string" ? body.nombre.trim() : "";
        const validez = Array.isArray(body.validez)
            ? body.validez.map((item) => {
                  const value = item as Record<string, unknown>;
                  return {
                      weekDay: Number(value.weekDay),
                      from: Array.isArray(value.from)
                          ? value.from.map((entry) => Number(entry))
                          : [],
                      to: Array.isArray(value.to)
                          ? value.to.map((entry) => Number(entry))
                          : [],
                  };
              })
            : [];
        const precio = Number(body.precio);
        const estado = typeof body.estado === "boolean" ? body.estado : true;
        const descripcion =
            typeof body.descripcion === "string" && body.descripcion.trim().length > 0
                ? body.descripcion.trim()
                : undefined;

        if (!proyecto) { ctx.addIssue({ code: "custom", path: ["proyecto"], message: "'proyecto' es requerido" }); return z.NEVER; }
        if (!nombre) { ctx.addIssue({ code: "custom", path: ["nombre"], message: "'nombre' es requerido" }); return z.NEVER; }
        if (!validez.length) { ctx.addIssue({ code: "custom", path: ["validez"], message: "'validez' es requerido" }); return z.NEVER; }
        if (!Number.isFinite(precio)) { ctx.addIssue({ code: "custom", path: ["precio"], message: "'precio' es requerido" }); return z.NEVER; }

        return { proyecto, nombre, validez, precio, estado, descripcion };
});

export type CreatePensionDto = z.infer<typeof CreatePensionSchema>;

export const CreatePensionInputSchema = z.object({
  proyecto: z.string().trim().min(1), nombre: z.string().trim().min(1),
  validez: z.array(z.object({ weekDay: z.number(), from: z.array(z.number()), to: z.array(z.number()) })).min(1),
  precio: z.number(), estado: z.boolean().optional(), descripcion: z.string().optional(),
}).refine((body) => CreatePensionSchema.safeParse(body).success).meta({ id: "CreatePensionInput" });
