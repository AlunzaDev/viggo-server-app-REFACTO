import { isUserAppAccess, type UserAppAccess } from "../../constants";
import { z, requiredText } from "../shared/zod";

export const LoginPhoneSchema = z.object({
  telefono: z.preprocess((value) => String(value ?? ""), requiredText("El teléfono es obligatorio")),
  password: z.preprocess((value) => String(value ?? ""), z.string().min(1, "La contraseña es obligatoria")),
  app: z.custom<UserAppAccess>(isUserAppAccess, "La aplicación no es válida"),
}, { error: "El teléfono es obligatorio" });

export type LoginPhoneDto = z.infer<typeof LoginPhoneSchema>;
