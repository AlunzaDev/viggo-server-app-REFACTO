import { describe, expect, it } from "vitest";
import { RegisterUserInputSchema, RegisterUserSchema } from "../../src/domain/dtos/auth/register-user.dto";
import { LoginEmailInputSchema, LoginEmailSchema } from "../../src/domain/dtos/auth/login-email.dto";
import { LoginPhoneInputSchema, LoginPhoneSchema } from "../../src/domain/dtos/auth/login-phone.dto";
import { ResetPasswordInputSchema, ResetPasswordSchema } from "../../src/domain/dtos/auth/reset-password.dto";
import { CreateUserInputSchema, CreateUserSchema } from "../../src/domain/dtos/auth/create-user.dto";
import { UpdateUserInputSchema, UpdateUserSchema } from "../../src/domain/dtos/auth/update-user.dto";
import { CreatePermissionProfileInputSchema, CreatePermissionProfileSchema } from "../../src/domain/dtos/auth/create-permission-profile.dto";
import { UpdatePermissionProfileInputSchema, UpdatePermissionProfileSchema } from "../../src/domain/dtos/auth/update-permission-profile.dto";
import type { ZodType } from "zod";

const user = { nombre: " Ana ", apellido: "Prueba", correo: "ANA@example.com", telefono: "1234567890", password: "secreto" };
const cases: [string, ZodType, ZodType, unknown, unknown][] = [
  ["registro", RegisterUserInputSchema, RegisterUserSchema, { ...user, password: "Secreto123" }, { ...user, password: "x" }],
  ["registro con contraseña débil", RegisterUserInputSchema, RegisterUserSchema, { ...user, password: "Secreto123" }, { ...user, password: "abc123" }],
  ["login por correo", LoginEmailInputSchema, LoginEmailSchema, { correo: user.correo, password: user.password, app: "OPERATIVE_MOBILE" }, { correo: user.correo, password: "", app: "OPERATIVE_MOBILE" }],
  ["login por teléfono", LoginPhoneInputSchema, LoginPhoneSchema, { telefono: user.telefono, password: user.password, app: "OPERATIVE_MOBILE" }, { telefono: user.telefono, password: user.password, app: "OTRA" }],
  ["recuperación", ResetPasswordInputSchema, ResetPasswordSchema, { token: "abc", newPassword: "Secreto123", confirmPassword: "Secreto123" }, { token: "abc", newPassword: "Secreto123", confirmPassword: "distinto" }],
  ["recuperación con contraseña débil", ResetPasswordInputSchema, ResetPasswordSchema, { token: "abc", newPassword: "Secreto123" }, { token: "abc", newPassword: "secreto123" }],
  ["crear usuario", CreateUserInputSchema, CreateUserSchema, { ...user, password: "Secreto123", coordinates: ["1", 2], nacimiento: "1000", allowedApps: ["ADMIN_WEB"], appPermissions: [{ app: "ADMIN_WEB", permissionProfileId: "profile" }] }, { ...user, password: "Secreto123", allowedApps: [], appPermissions: [{ app: "ADMIN_WEB", permissionProfileId: "profile" }] }],
  ["crear usuario con contraseña débil", CreateUserInputSchema, CreateUserSchema, { ...user, password: "Secreto123" }, user],
  ["actualizar usuario con contraseña débil", UpdateUserInputSchema, UpdateUserSchema, { password: "Secreto123" }, { password: "secreto" }],
  ["actualizar usuario", UpdateUserInputSchema, UpdateUserSchema, { correo: "ANA@example.com", coordinates: [1, "2"] }, {}],
  ["crear perfil", CreatePermissionProfileInputSchema, CreatePermissionProfileSchema, { app: "ADMIN_WEB", nombre: "Admin", modules: ["Users", "users"] }, { app: "ADMIN_WEB", nombre: "Admin", modules: ["tickets"] }],
  ["actualizar perfil", UpdatePermissionProfileInputSchema, UpdatePermissionProfileSchema, { modules: ["users"], estado: false }, { app: "ADMIN_WEB", nombre: "Admin" }],
];

describe("Entradas HTTP canónicas de autenticación", () => {
  it.each(cases)("%s coincide con el DTO para entradas canónicas válidas e inválidas", (_name, input, dto, valid, invalid) => {
    expect(input.safeParse(valid).success).toBe(true);
    expect(dto.safeParse(valid).success).toBe(true);
    expect(input.safeParse(invalid).success).toBe(false);
    expect(dto.safeParse(invalid).success).toBe(false);
  });

  it("el registro publica los campos de entrada, no los valores generados", () => {
    expect(Object.keys(RegisterUserInputSchema.shape)).toEqual(["nombre", "apellido", "correo", "telefono", "password"]);
    expect(RegisterUserSchema.parse({ ...user, password: "Secreto123" })).toMatchObject({ rol: "CLIENT_ROLE", estado: true, parkings: [] });
  });
});
