import { z, requiredText } from "../shared/zod";

export const ResendValidationEmailSchema = z.object({
  correo: requiredText("'correo' es requerido").toLowerCase(),
}, { error: "'correo' es requerido" });

export type ResendValidationEmailDto = z.infer<typeof ResendValidationEmailSchema>;
