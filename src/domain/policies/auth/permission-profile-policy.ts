import {
  getInvalidUserModulesForApp,
  isPermissionLevel,
  type UserAppAccess,
  type UserModuleAccess,
} from "../../constants";
import { CustomError } from "../../errors/custom.error";

export const INVALID_PERMISSION_LEVEL_MESSAGE = "Nivel de permiso inválido";
export const LEVEL_OUTSIDE_PROFILE_MESSAGE =
  "Cada nivel debe corresponder a un módulo del perfil";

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

/** Without `modules` only the values are checked; the keys are checked once the modules are known. */
export function getModuleLevelsError(
  levels: Record<string, unknown>,
  modules?: readonly UserModuleAccess[],
): string | undefined {
  if (Object.values(levels).some((level) => !isPermissionLevel(level))) {
    return INVALID_PERMISSION_LEVEL_MESSAGE;
  }

  if (
    modules &&
    Object.keys(levels).some(
      (module) => !modules.includes(module as UserModuleAccess),
    )
  ) {
    return LEVEL_OUTSIDE_PROFILE_MESSAGE;
  }

  return undefined;
}
