import { z, requiredText } from "../shared/zod";

export const ForgotPasswordSchema = z.object({
  correo: requiredText("'correo' es requerido").toLowerCase(),
}, { error: "'correo' es requerido" }).meta({ id: "ForgotPasswordInput" });

export type ForgotPasswordDto = z.infer<typeof ForgotPasswordSchema>;
