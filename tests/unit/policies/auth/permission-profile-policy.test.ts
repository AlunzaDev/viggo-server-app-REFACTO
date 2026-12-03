import { describe, expect, it } from "vitest";
import { USER_APPS } from "../../../../src/domain/constants";
import { validateModulesForApp } from "../../../../src/domain/policies/auth/permission-profile-policy";

describe("validateModulesForApp", () => {
  it("acepta módulos de la aplicación", () => {
    expect(() => validateModulesForApp(USER_APPS.ADMIN_WEB, ["users", "projects"])).not.toThrow();
  });
  it("rechaza una lista vacía", () => {
    expect(() => validateModulesForApp(USER_APPS.ADMIN_WEB, []))
      .toThrow(expect.objectContaining({ name: "CustomError", statusCode: 400, code: "BAD_REQUEST", message: "El perfil debe incluir al menos un módulo" }));
  });
  it("rechaza módulos de otra aplicación y conserva su orden sin duplicados", () => {
    expect(() => validateModulesForApp(USER_APPS.ADMIN_WEB, ["users", "tickets", "cashPayments", "tickets"]))
      .toThrow(expect.objectContaining({ name: "CustomError", statusCode: 400, code: "BAD_REQUEST", message: "Los siguientes módulos no pertenecen a ADMIN_WEB: tickets, cashPayments" }));
  });
  it("acepta módulos repetidos si pertenecen a la aplicación", () => {
    expect(() => validateModulesForApp(USER_APPS.ADMIN_WEB, ["users", "users"])).not.toThrow();
  });
  it("acepta tickets en la aplicación móvil", () => {
    expect(() => validateModulesForApp(USER_APPS.OPERATIVE_MOBILE, ["tickets"])).not.toThrow();
  });
});
