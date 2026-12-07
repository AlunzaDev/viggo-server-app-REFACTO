import { PASSWORD_POLICY_REGEX } from "@alunzadev/viggo-contracts";
import { AUTH_ROLE_VALUES, USER_APP_VALUES } from "../../constants";
import { z, requiredText } from "../shared/zod";

const permission = z.object({ app: z.enum(USER_APP_VALUES), permissionProfileId: z.string().min(1) });
const numericInput = z.union([z.number(), z.string().refine((value) => !Number.isNaN(Number(value)))]).meta({ description: "Número o texto convertible a número" });
export const userHttpFields = {
  nombre: requiredText("'nombre' es requerido"), apellido: requiredText("'apellido' es requerido"),
  correo: requiredText("'correo' es requerido"), telefono: requiredText("'telefono' es requerido"),
  password: z.string().regex(PASSWORD_POLICY_REGEX), rol: z.enum(AUTH_ROLE_VALUES).optional(),
  coordinates: z.array(numericInput).optional(), nacimiento: numericInput.optional(),
  allowedApps: z.array(z.enum(USER_APP_VALUES)).optional(), appPermissions: z.array(permission).optional().meta({ description: "Un perfil por aplicación; la aplicación debe estar incluida en allowedApps cuando se envían ambos campos" }),
  parkings: z.array(z.string()).optional(), img: z.string().optional(), google: z.boolean().optional(),
};
