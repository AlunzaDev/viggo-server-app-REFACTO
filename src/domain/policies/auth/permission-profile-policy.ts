import { getInvalidUserModulesForApp, type UserAppAccess, type UserModuleAccess } from "../../constants";
import { CustomError } from "../../errors/custom.error";

export function validateModulesForApp(
  app: UserAppAccess,
  modules: UserModuleAccess[],
): void {
  if (modules.length === 0) {
    throw CustomError.badRequest("El perfil debe incluir al menos un módulo");
  }

  const invalidModules = getInvalidUserModulesForApp(modules, app);

  if (invalidModules.length > 0) {
    throw CustomError.badRequest(
      `Los siguientes módulos no pertenecen a ${app}: ${invalidModules.join(", ")}`,
    );
  }
}
