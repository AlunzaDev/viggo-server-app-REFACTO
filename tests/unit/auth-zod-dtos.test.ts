import { PASSWORD_POLICY_MESSAGE } from "@alunzadev/viggo-contracts";
import { describe, expect, it } from "vitest";
import { AUTH_ROLES, USER_APPS } from "../../src/domain/constants";
import { boolish, parseWith, requiredText, uuid } from "../../src/domain/dtos/shared/zod";
import { RegisterUserSchema } from "../../src/domain/dtos/auth/register-user.dto";
import { LoginEmailSchema } from "../../src/domain/dtos/auth/login-email.dto";
import { LoginPhoneSchema } from "../../src/domain/dtos/auth/login-phone.dto";
import { ForgotPasswordSchema } from "../../src/domain/dtos/auth/forgot-password.dto";
import { ResendValidationEmailSchema } from "../../src/domain/dtos/auth/resend-validation-email.dto";
import { ResetPasswordSchema } from "../../src/domain/dtos/auth/reset-password.dto";
import { CreateUserSchema } from "../../src/domain/dtos/auth/create-user.dto";
import { UpdateUserSchema } from "../../src/domain/dtos/auth/update-user.dto";
import { CreatePermissionProfileSchema } from "../../src/domain/dtos/auth/create-permission-profile.dto";
import { UpdatePermissionProfileSchema } from "../../src/domain/dtos/auth/update-permission-profile.dto";

const user = { nombre: " Ana ", apellido: " Pérez ", correo: " ANA@EXAMPLE.COM ", telefono: " 123 ", password: " secret " };
const adminUser = { ...user, password: "Secreto123" };
const app = USER_APPS.ADMIN_WEB;
const permission = { app, permissionProfileId: " perfil " };

describe("Helpers zod", () => {
  it("recorta texto y devuelve el primer mensaje", () => {
    expect(parseWith(requiredText("Falta texto"), "  ")).toEqual(["Falta texto"]);
    expect(parseWith(requiredText("Falta texto"), " Ana ")).toEqual([undefined, "Ana"]);
  });
  it("boolish conserva booleanos y reconoce los textos multipart", () => {
    expect(boolish("Booleano inválido").parse(" TRUE ")).toBe(true);
    expect(boolish("Booleano inválido").parse("0")).toBe(false);
    expect(boolish("Booleano inválido").parse(1)).toBe(true);
    expect(parseWith(boolish("Booleano inválido"), "otro")).toEqual(["Booleano inválido"]);
  });
  it("usa la regla UUID de VIGGO, no la de ObjectId", () => {
    const id = "00000000-0000-0000-0000-000000000000";
    expect(uuid("Id inválido").parse(` ${id} `)).toBe(id);
    expect(parseWith(uuid("Id inválido"), "a".repeat(24))).toEqual(["Id inválido"]);
  });
});

describe("DTOs de auth", () => {
  it("registro normaliza y no acepta privilegios del cliente", () => {
    expect(RegisterUserSchema.parse({ ...adminUser, rol: AUTH_ROLES.SUPER, parkings: ["otro"], modules: ["users"], estado: false, google: true, extra: 1 })).toEqual({
      nombre: "Ana", apellido: "Pérez", correo: "ana@example.com", telefono: "123", password: "Secreto123",
      rol: AUTH_ROLES.CLIENT, parkings: [], modules: [], estado: true, google: false,
    });
  });
  it("registro conserva el primer error y el orden de contraseña", () => {
    expect(parseWith(RegisterUserSchema, {})).toEqual(["'nombre' es requerido"]);
    expect(parseWith(RegisterUserSchema, { ...user, password: "" })).toEqual(["'password' es requerido"]);
    expect(parseWith(RegisterUserSchema, { ...user, password: "abc123" })).toEqual([PASSWORD_POLICY_MESSAGE]);
    expect(parseWith(RegisterUserSchema, { ...user, password: "secreto123" })).toEqual([PASSWORD_POLICY_MESSAGE]);
    expect(parseWith(RegisterUserSchema, adminUser)[1]).toMatchObject({ password: "Secreto123" });
  });
  it("login por correo conserva coerción y no recorta contraseña", () => {
    expect(LoginEmailSchema.parse({ correo: " A@B ", password: 123, app, extra: true })).toEqual({ correo: "a@b", password: "123", app });
    expect(LoginEmailSchema.parse({ correo: " A@B ", password: " x ", app }).password).toBe(" x ");
    expect(parseWith(LoginEmailSchema, {})).toEqual(["El correo es obligatorio"]);
    expect(parseWith(LoginEmailSchema, { correo: "x" })).toEqual(["La contraseña es obligatoria"]);
    expect(parseWith(LoginEmailSchema, { correo: "x", password: "x" })).toEqual(["La aplicación no es válida"]);
  });
  it("login por teléfono conserva coerción y orden", () => {
    expect(LoginPhoneSchema.parse({ telefono: 123, password: 456, app })).toEqual({ telefono: "123", password: "456", app });
    expect(parseWith(LoginPhoneSchema, {})).toEqual(["El teléfono es obligatorio"]);
    expect(parseWith(LoginPhoneSchema, { telefono: "123" })).toEqual(["La contraseña es obligatoria"]);
  });
  it("recuperación normaliza el correo sin añadir validación de formato", () => {
    expect(ForgotPasswordSchema.parse({ correo: " ANA ", extra: 1 })).toEqual({ correo: "ana" });
    expect(parseWith(ForgotPasswordSchema, { correo: 5 })).toEqual(["'correo' es requerido"]);
  });
  it("reenvío normaliza el correo", () => {
    expect(ResendValidationEmailSchema.parse({ correo: " A@B " })).toEqual({ correo: "a@b" });
    expect(parseWith(ResendValidationEmailSchema, {})).toEqual(["'correo' es requerido"]);
  });
  it("reset descarta confirmación", () => {
    expect(ResetPasswordSchema.parse({ token: " token ", newPassword: "Secreto123", confirmPassword: "Secreto123" })).toEqual({ token: "token", newPassword: "Secreto123" });
    expect(ResetPasswordSchema.parse({ token: "token", newPassword: "Secreto123", confirmPassword: 5 })).toEqual({ token: "token", newPassword: "Secreto123" });
  });
  it("reset, creación y actualización exigen la regla de contraseña de viggo-contracts", () => {
    for (const weak of ["123456", "secreto123", "SECRETO123", "Secretos", " Secreto123 ", "Sec123"]) {
      expect(parseWith(ResetPasswordSchema, { token: "x", newPassword: weak })).toEqual([PASSWORD_POLICY_MESSAGE]);
      expect(parseWith(CreateUserSchema, { ...adminUser, password: weak })).toEqual([PASSWORD_POLICY_MESSAGE]);
      expect(parseWith(UpdateUserSchema, { password: weak })).toEqual([PASSWORD_POLICY_MESSAGE]);
    }
    expect(UpdateUserSchema.parse({ password: "Secreto123" }).password).toBe("Secreto123");
  });
  it("reset conserva orden de token, contraseña y confirmación", () => {
    expect(parseWith(ResetPasswordSchema, {})).toEqual(["'token' es requerido"]);
    expect(parseWith(ResetPasswordSchema, { token: "x", newPassword: "", confirmPassword: "x" })).toEqual(["'newPassword' es requerido"]);
    expect(parseWith(ResetPasswordSchema, { token: "x", newPassword: "123", confirmPassword: "x" })).toEqual([PASSWORD_POLICY_MESSAGE]);
    expect(parseWith(ResetPasswordSchema, { token: "x", newPassword: "Secreto123", confirmPassword: "x" })).toEqual(["Las contraseñas no coinciden"]);
  });
  it("creación de usuario conserva coerciones, defaults y permisos", () => {
    expect(CreateUserSchema.parse({ ...adminUser, coordinates: ["1", null], nacimiento: "42", allowedApps: [app, app], appPermissions: [permission], parkings: [" p ", "p"], img: "  ", estado: "false" })).toEqual({
      nombre: "Ana", apellido: "Pérez", correo: "ana@example.com", telefono: "123", password: "Secreto123", rol: AUTH_ROLES.CLIENT,
      coordinates: [1, 0], nacimiento: 42, allowedApps: [app], appPermissions: [{ app, permissionProfileId: "perfil" }],
      parkings: ["p"], img: undefined, estado: true, google: false, emailValidated: false,
    });
  });
  it("creación de usuario conserva el orden de rol, coordenadas y aplicaciones", () => {
    expect(parseWith(CreateUserSchema, { ...adminUser, rol: "otro", coordinates: ["x"], allowedApps: 1 })).toEqual(["'rol' no es válido"]);
    expect(parseWith(CreateUserSchema, { ...adminUser, coordinates: ["x"], allowedApps: 1 })).toEqual(["'coordinates' debe contener solo números"]);
    expect(parseWith(CreateUserSchema, { ...adminUser, nacimiento: "x", allowedApps: 1 })).toEqual(["'nacimiento' debe ser numérico"]);
    expect(parseWith(CreateUserSchema, { ...adminUser, allowedApps: 1, appPermissions: 1 })).toEqual(["'allowedApps' contiene aplicaciones no válidas"]);
  });
  it("creación conserva el mensaje de asignaciones duplicadas", () => {
    expect(parseWith(CreateUserSchema, { ...adminUser, allowedApps: [app], appPermissions: [permission, permission] })).toEqual(["'appPermissions' contiene asignaciones no válidas"]);
    expect(parseWith(CreateUserSchema, { ...adminUser, appPermissions: [permission] })).toEqual(["Cada asignación de permisos debe corresponder a una aplicación incluida en 'allowedApps'"]);
  });
  it("actualización valida permisos antes que nombre y conserva duplicados", () => {
    expect(parseWith(UpdateUserSchema, { nombre: "", appPermissions: 1 })).toEqual(["'appPermissions' debe ser un arreglo"]);
    expect(parseWith(UpdateUserSchema, { nombre: "", appPermissions: [permission, permission] })).toEqual(["'appPermissions' solo permite un perfil por aplicación"]);
    expect(parseWith(UpdateUserSchema, { nombre: "", apellido: "", rol: "otro" })).toEqual(["'nombre' no puede ir vacío"]);
  });
  it("actualización ignora tipos de texto no string, no descarta imagen vacía", () => {
    const result = UpdateUserSchema.parse({ nombre: 5, correo: " A@B ", coordinates: ["1", "2"], nacimiento: null, img: "", extra: 1 });
    expect(result).toMatchObject({ nombre: undefined, correo: "a@b", coordinates: [1, 2], nacimiento: 0, img: "" });
    expect(result).not.toHaveProperty("extra");
    expect(parseWith(UpdateUserSchema, { nombre: 5 })).toEqual(["Debes enviar al menos un campo para actualizar"]);
  });
  it("actualización conserva orden de aplicaciones y coordenadas", () => {
    expect(parseWith(UpdateUserSchema, { allowedApps: "x", coordinates: "x" })).toEqual(["'allowedApps' contiene aplicaciones no válidas"]);
    expect(parseWith(UpdateUserSchema, { coordinates: "x", nacimiento: "x" })).toEqual(["'coordinates' debe ser un arreglo"]);
    expect(parseWith(UpdateUserSchema, { allowedApps: [], appPermissions: [permission] })).toEqual(["Cada asignación de permisos debe corresponder a una aplicación incluida en 'allowedApps'"]);
  });
  it("creación de perfil conserva alias, deduplicación y defaults", () => {
    expect(CreatePermissionProfileSchema.parse({ app, nombre: " Perfil ", modules: ["USERS", "users"], descripcion: " ", estado: "false", extra: 1 })).toEqual({ app, nombre: "Perfil", modules: ["users"], levels: { users: "full" }, descripcion: undefined, estado: true });
  });
  it("creación de perfil conserva mensajes y orden", () => {
    expect(parseWith(CreatePermissionProfileSchema, {})).toEqual(["'app' no es una aplicación válida"]);
    expect(parseWith(CreatePermissionProfileSchema, { app })).toEqual(["'nombre' es requerido"]);
    expect(parseWith(CreatePermissionProfileSchema, { app, nombre: "x", modules: ["tickets"] })).toEqual(["Los siguientes módulos no pertenecen a ADMIN_WEB: tickets"]);
    expect(parseWith(CreatePermissionProfileSchema, { app, nombre: "x", modules: [] })).toEqual(["'modules' debe incluir al menos un módulo válido para la aplicación seleccionada"]);
  });
  it("actualización de perfil conserva app inmutable y orden", () => {
    expect(parseWith(UpdatePermissionProfileSchema, { app, nombre: "", modules: 1 })).toEqual(["'app' no puede modificarse después de crear el perfil"]);
    expect(parseWith(UpdatePermissionProfileSchema, { nombre: "", modules: 1 })).toEqual(["'nombre' no puede ir vacío"]);
    expect(parseWith(UpdatePermissionProfileSchema, { modules: ["otro"] })).toEqual(["Módulos inválidos: otro"]);
    expect(parseWith(UpdatePermissionProfileSchema, { modules: [] })).toEqual(["'modules' debe incluir al menos un módulo válido"]);
    expect(parseWith(UpdatePermissionProfileSchema, {})).toEqual(["Debes enviar al menos un campo para actualizar"]);
    expect(UpdatePermissionProfileSchema.parse({ descripcion: " ", estado: false, extra: 1 })).toEqual({ nombre: undefined, modules: undefined, descripcion: "", estado: false });
  });
});
