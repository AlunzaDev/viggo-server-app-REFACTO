import { PASSWORD_POLICY_MESSAGE, PASSWORD_POLICY_REGEX } from "@alunzadev/viggo-contracts";
import { z, requiredText } from "../shared/zod";

export const ResetPasswordSchema = z.object({
  token: requiredText("'token' es requerido"),
  newPassword: z.string({ error: "'newPassword' es requerido" })
    .min(1, "'newPassword' es requerido")
    .regex(PASSWORD_POLICY_REGEX, PASSWORD_POLICY_MESSAGE),
  confirmPassword: z.preprocess((value) => typeof value === "string" ? value : undefined, z.string().optional()),
}, { error: "'token' es requerido" }).refine((body) => body.confirmPassword === undefined || body.confirmPassword === body.newPassword, {
  message: "Las contraseñas no coinciden",
  path: ["confirmPassword"],
}).transform(({ token, newPassword }) => ({ token, newPassword }));

export type ResetPasswordDto = z.infer<typeof ResetPasswordSchema>;

export const ResetPasswordInputSchema = z.object({
  token: requiredText("'token' es requerido"),
  newPassword: z.string().regex(PASSWORD_POLICY_REGEX),
  confirmPassword: z.string().optional(),
}).refine((body) => ResetPasswordSchema.safeParse(body).success, { message: "Datos inválidos" }).meta({ id: "ResetPasswordInput" });
