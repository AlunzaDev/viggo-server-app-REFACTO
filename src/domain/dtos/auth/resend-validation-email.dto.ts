import { z, requiredText } from "../shared/zod";

export const ResendValidationEmailSchema = z.object({
  correo: requiredText("'correo' es requerido").toLowerCase(),
}, { error: "'correo' es requerido" }).meta({ id: "ResendValidationEmailInput" });

export type ResendValidationEmailDto = z.infer<typeof ResendValidationEmailSchema>;
