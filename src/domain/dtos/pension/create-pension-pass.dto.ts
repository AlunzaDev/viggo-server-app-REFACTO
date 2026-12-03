import { z } from "../shared/zod";

export const CreatePensionPassSchema = z.object({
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
}).transform((body, ctx) => {
        const name = typeof body.name === "string" ? body.name.trim() : "";
        const pension = typeof body.pension === "string" ? body.pension.trim() : "";
        const idPass = typeof body.idPass === "string" ? body.idPass.trim() : "";
        const vigent = typeof body.vigent === "boolean" ? body.vigent : false;
        const antiPassback =
            typeof body.antiPassback === "boolean" ? body.antiPassback : true;
        const inParking = typeof body.inParking === "boolean" ? body.inParking : false;
        const created = Number(body.created);
        const from = body.from === undefined ? -1 : Number(body.from);
        const to = body.to === undefined ? -1 : Number(body.to);
        const estado = typeof body.estado === "boolean" ? body.estado : true;
        const usuario = typeof body.usuario === "string" ? body.usuario.trim() : undefined;

        if (!name) { ctx.addIssue({ code: "custom", path: ["name"], message: "'name' es requerido" }); return z.NEVER; }
        if (!pension) { ctx.addIssue({ code: "custom", path: ["pension"], message: "'pension' es requerido" }); return z.NEVER; }
        if (!idPass) { ctx.addIssue({ code: "custom", path: ["idPass"], message: "'idPass' es requerido" }); return z.NEVER; }
        if (!Number.isFinite(created)) { ctx.addIssue({ code: "custom", path: ["created"], message: "'created' es requerido" }); return z.NEVER; }

        return { name, pension, idPass, vigent, antiPassback, inParking, created, from, to, estado, usuario };
});

export type CreatePensionPassDto = z.infer<typeof CreatePensionPassSchema>;

export const CreatePensionPassInputSchema = z.object({
  name: z.string().trim().min(1), pension: z.string().trim().min(1), idPass: z.string().trim().min(1),
  vigent: z.boolean().optional(), antiPassback: z.boolean().optional(), inParking: z.boolean().optional(),
  created: z.number(), from: z.number().optional(), to: z.number().optional(), estado: z.boolean().optional(), usuario: z.string().optional(),
}).refine((body) => CreatePensionPassSchema.safeParse(body).success).meta({ id: "CreatePensionPassInput" });
