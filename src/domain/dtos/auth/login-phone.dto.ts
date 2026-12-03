import { USER_APP_VALUES, isUserAppAccess, type UserAppAccess } from "../../constants";
import { z, requiredText } from "../shared/zod";

export const LoginPhoneSchema = z.object({
  telefono: z.preprocess((value) => String(value ?? ""), requiredText("El teléfono es obligatorio")),
  password: z.preprocess((value) => String(value ?? ""), z.string().min(1, "La contraseña es obligatoria")),
  app: z.custom<UserAppAccess>(isUserAppAccess, "La aplicación no es válida"),
}, { error: "El teléfono es obligatorio" });

export type LoginPhoneDto = z.infer<typeof LoginPhoneSchema>;

export const LoginPhoneInputSchema = z.object({
  telefono: requiredText("El teléfono es obligatorio"),
  password: z.string().min(1),
  app: z.enum(USER_APP_VALUES),
}).refine((body) => LoginPhoneSchema.safeParse(body).success, { message: "Datos inválidos" }).meta({ id: "LoginPhoneInput" });
