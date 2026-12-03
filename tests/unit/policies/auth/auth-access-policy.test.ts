import { describe, expect, it } from "vitest";
import { AUTH_ROLES, USER_APPS } from "../../../../src/domain/constants";
import { UsuarioEntity } from "../../../../src/domain/entities/auth/usuario.entity";
import { validateApplicationAccess, validateProjectAssignments, validateUserStatus } from "../../../../src/domain/policies/auth/auth-access-policy";

const user = (overrides: Partial<UsuarioEntity> = {}): UsuarioEntity => new UsuarioEntity({
  id: "user-1", nombre: "Test", apellido: "User", correo: "test@example.com",
  telefono: "1234567890", password: "unused", emailValidated: true,
  rol: AUTH_ROLES.ADMIN, parkings: [], estado: true, google: false,
  allowedApps: [USER_APPS.ADMIN_WEB], appPermissions: [], ...overrides,
});

describe("validateUserStatus", () => {
  it("permite un usuario activo y validado", () => {
    expect(() => validateUserStatus(user())).not.toThrow();
  });
  it("rechaza un usuario inactivo antes de validar el correo", () => {
    expect(() => validateUserStatus(user({ estado: false, emailValidated: false })))
      .toThrow(expect.objectContaining({ name: "CustomError", statusCode: 403, code: "FORBIDDEN", message: "Usuario inactivo" }));
  });
  it("rechaza un correo no validado", () => {
    expect(() => validateUserStatus(user({ emailValidated: false })))
      .toThrow(expect.objectContaining({ name: "CustomError", statusCode: 403, code: "FORBIDDEN", message: "Debes validar tu correo primero" }));
  });
});

describe("validateApplicationAccess", () => {
  it("permite el acceso web de un administrador", () => {
    expect(() => validateApplicationAccess(user(), USER_APPS.ADMIN_WEB)).not.toThrow();
  });
  it("rechaza una aplicación no asignada antes de comprobar el rol", () => {
    expect(() => validateApplicationAccess(user({ rol: AUTH_ROLES.CLIENT, allowedApps: [] }), USER_APPS.ADMIN_WEB))
      .toThrow(expect.objectContaining({ name: "CustomError", statusCode: 403, code: "FORBIDDEN", message: "No tienes acceso a esta aplicación" }));
  });
  it("rechaza un rol incompatible con web", () => {
    expect(() => validateApplicationAccess(user({ rol: AUTH_ROLES.CLIENT }), USER_APPS.ADMIN_WEB))
      .toThrow(expect.objectContaining({ name: "CustomError", statusCode: 403, code: "FORBIDDEN", message: "Tu rol no permite acceder a esta aplicación" }));
  });
  it("permite el acceso móvil de un cliente si está asignado", () => {
    expect(() => validateApplicationAccess(user({ rol: AUTH_ROLES.CLIENT, allowedApps: [USER_APPS.OPERATIVE_MOBILE] }), USER_APPS.OPERATIVE_MOBILE)).not.toThrow();
  });
});

describe("validateProjectAssignments", () => {
  it("permite omitir los proyectos", () => {
    expect(() => validateProjectAssignments({ rol: AUTH_ROLES.ADMIN })).not.toThrow();
  });
  it("permite una lista vacía", () => {
    expect(() => validateProjectAssignments({ rol: AUTH_ROLES.ADMIN, parkings: [] })).not.toThrow();
  });
  it("ignora cadenas vacías al contar proyectos", () => {
    expect(() => validateProjectAssignments({ rol: AUTH_ROLES.ADMIN, parkings: ["p1", ""] })).not.toThrow();
  });
  it("rechaza múltiples proyectos de un usuario no SUPER", () => {
    expect(() => validateProjectAssignments({ rol: AUTH_ROLES.ADMIN, parkings: ["p1", "p2"] }))
      .toThrow(expect.objectContaining({ name: "CustomError", statusCode: 400, code: "BAD_REQUEST", message: "Por ahora solo se permite un proyecto asignado para usuarios que no son super administrador" }));
  });
  it("permite múltiples proyectos para SUPER", () => {
    expect(() => validateProjectAssignments({ rol: AUTH_ROLES.SUPER, parkings: ["p1", "p2"] })).not.toThrow();
  });
  it("permite múltiples proyectos cuando no se proporciona rol", () => {
    expect(() => validateProjectAssignments({ parkings: ["p1", "p2"] })).not.toThrow();
  });
  it("cuenta proyectos duplicados como asignaciones independientes", () => {
    expect(() => validateProjectAssignments({ rol: AUTH_ROLES.ADMIN, parkings: ["p1", "p1"] }))
      .toThrow(expect.objectContaining({ name: "CustomError", statusCode: 400, code: "BAD_REQUEST", message: "Por ahora solo se permite un proyecto asignado para usuarios que no son super administrador" }));
  });
});
