import { z, requiredText } from "../shared/zod";

export const ResetPasswordSchema = z.object({
  token: requiredText("'token' es requerido"),
  newPassword: z.string({ error: "'newPassword' es requerido" })
    .min(1, "'newPassword' es requerido")
    .min(6, "'newPassword' debe tener al menos 6 caracteres"),
  confirmPassword: z.preprocess((value) => typeof value === "string" ? value : undefined, z.string().optional()),
}, { error: "'token' es requerido" }).refine((body) => body.confirmPassword === undefined || body.confirmPassword === body.newPassword, {
  message: "Las contraseñas no coinciden",
  path: ["confirmPassword"],
}).transform(({ token, newPassword }) => ({ token, newPassword }));

export type ResetPasswordDto = z.infer<typeof ResetPasswordSchema>;

export const ResetPasswordInputSchema = z.object({
  token: requiredText("'token' es requerido"),
  newPassword: z.string().min(6),
  confirmPassword: z.string().optional(),
}).refine((body) => ResetPasswordSchema.safeParse(body).success, { message: "Datos inválidos" }).meta({ id: "ResetPasswordInput" });
