import { expectedUpdatedAt, expectedUpdatedAtInput, z } from "../shared/zod";

export const UpdatePensionPassSchema = z.object({
  name: z.unknown().optional(),
  pension: z.unknown().optional(),
  idPass: z.unknown().optional(),
  vigent: z.unknown().optional(),
  antiPassback: z.unknown().optional(),
  inParking: z.unknown().optional(),
  created: z.unknown().optional(),
  from: z.unknown().optional(),
  to: z.unknown().optional(),
  estado: z.unknown().optional(),
  usuario: z.unknown().optional(),
  expectedUpdatedAt,
}).transform((body) => {
  return {
    name: typeof body.name === "string" ? body.name.trim() : undefined,
    pension: typeof body.pension === "string" ? body.pension.trim() : undefined,
    idPass: typeof body.idPass === "string" ? body.idPass.trim() : undefined,
    vigent: typeof body.vigent === "boolean" ? body.vigent : undefined,
    antiPassback: typeof body.antiPassback === "boolean" ? body.antiPassback : undefined,
    inParking: typeof body.inParking === "boolean" ? body.inParking : undefined,
    created: body.created !== undefined ? Number(body.created) : undefined,
    from: body.from !== undefined ? Number(body.from) : undefined,
    to: body.to !== undefined ? Number(body.to) : undefined,
    estado: typeof body.estado === "boolean" ? body.estado : undefined,
    usuario: typeof body.usuario === "string" ? body.usuario.trim() : undefined,
    expectedUpdatedAt: body.expectedUpdatedAt,
  };
});

export type UpdatePensionPassDto = z.infer<typeof UpdatePensionPassSchema>;

export const UpdatePensionPassInputSchema = z.object({
  name: z.string().optional(), pension: z.string().optional(), idPass: z.string().optional(),
  vigent: z.boolean().optional(), antiPassback: z.boolean().optional(), inParking: z.boolean().optional(),
  created: z.number().optional(), from: z.number().optional(), to: z.number().optional(), estado: z.boolean().optional(), usuario: z.string().optional(),
  expectedUpdatedAt: expectedUpdatedAtInput,
}).refine((body) => UpdatePensionPassSchema.safeParse(body).success).meta({ id: "UpdatePensionPassInput" });
