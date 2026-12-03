import { isUserAppAccess, type UserAppAccess } from "../../constants";
import { z, requiredText } from "../shared/zod";

export const LoginEmailSchema = z.object({
  correo: z.preprocess((value) => String(value ?? ""), requiredText("El correo es obligatorio").toLowerCase()),
  password: z.preprocess((value) => String(value ?? ""), z.string().min(1, "La contraseña es obligatoria")),
  app: z.custom<UserAppAccess>(isUserAppAccess, "La aplicación no es válida"),
}, { error: "El correo es obligatorio" });

export type LoginEmailDto = z.infer<typeof LoginEmailSchema>;
