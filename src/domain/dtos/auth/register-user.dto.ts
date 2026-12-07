import { PASSWORD_POLICY_MESSAGE, PASSWORD_POLICY_REGEX } from "@alunzadev/viggo-contracts";
import { AUTH_ROLES, type UserModuleAccess, type UserRole } from "../../constants";
import { z, requiredText } from "../shared/zod";

export const RegisterUserInputSchema = z.object({
  nombre: requiredText("'nombre' es requerido"),
  apellido: requiredText("'apellido' es requerido"),
  correo: requiredText("'correo' es requerido").toLowerCase(),
  telefono: requiredText("'telefono' es requerido"),
  password: z.string({ error: "'password' es requerido" })
    .min(1, "'password' es requerido")
    .regex(PASSWORD_POLICY_REGEX, PASSWORD_POLICY_MESSAGE),
}, { error: "'nombre' es requerido" }).meta({ id: "RegisterUserInput" });

export const RegisterUserSchema = RegisterUserInputSchema.transform((body) => ({
  ...body,
  rol: AUTH_ROLES.CLIENT as UserRole,
  parkings: [] as string[],
  modules: [] as UserModuleAccess[],
  estado: true,
  google: false,
}));

export type RegisterUserDto = z.infer<typeof RegisterUserSchema>;
