import { USER_APP_VALUES, isUserAppAccess, type UserAppAccess } from "../../constants";
import { z, requiredText } from "../shared/zod";

export const LoginEmailSchema = z.object({
  correo: z.preprocess((value) => String(value ?? ""), requiredText("El correo es obligatorio").toLowerCase()),
  password: z.preprocess((value) => String(value ?? ""), z.string().min(1, "La contraseña es obligatoria")),
  app: z.custom<UserAppAccess>(isUserAppAccess, "La aplicación no es válida"),
}, { error: "El correo es obligatorio" });

export type LoginEmailDto = z.infer<typeof LoginEmailSchema>;

export const LoginEmailInputSchema = z.object({
  correo: requiredText("El correo es obligatorio"),
  password: z.string().min(1),
  app: z.enum(USER_APP_VALUES),
}).refine((body) => LoginEmailSchema.safeParse(body).success, { message: "Datos inválidos" }).meta({ id: "LoginEmailInput" });
