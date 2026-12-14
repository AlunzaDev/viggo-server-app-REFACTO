import { expectedUpdatedAt, expectedUpdatedAtInput, z } from "../shared/zod";

export const UpdatePensionSchema = z.object({
  proyecto: z.unknown().optional(),
  nombre: z.unknown().optional(),
  validez: z.unknown().optional(),
  precio: z.unknown().optional(),
  estado: z.unknown().optional(),
  descripcion: z.unknown().optional(),
  expectedUpdatedAt,
}).transform((body) => {
  return {
    proyecto: typeof body.proyecto === "string" ? body.proyecto.trim() : undefined,
    nombre: typeof body.nombre === "string" ? body.nombre.trim() : undefined,
    validez: Array.isArray(body.validez)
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
                    : undefined,
    precio: body.precio !== undefined ? Number(body.precio) : undefined,
    estado: typeof body.estado === "boolean" ? body.estado : undefined,
    descripcion: typeof body.descripcion === "string"
                    ? body.descripcion.trim()
                    : undefined,
    expectedUpdatedAt: body.expectedUpdatedAt,
  };
});

export type UpdatePensionDto = z.infer<typeof UpdatePensionSchema>;

export const UpdatePensionInputSchema = z.object({
  proyecto: z.string().optional(), nombre: z.string().optional(),
  validez: z.array(z.object({ weekDay: z.number(), from: z.array(z.number()), to: z.array(z.number()) })).optional(),
  precio: z.number().optional(), estado: z.boolean().optional(), descripcion: z.string().optional(),
  expectedUpdatedAt: expectedUpdatedAtInput,
}).refine((body) => UpdatePensionSchema.safeParse(body).success).meta({ id: "UpdatePensionInput" });
