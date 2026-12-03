import { AUTH_ROLES, isRoleAllowedForApp, type UserAppAccess } from "../../constants";
import type { UserEntity } from "../../entities/auth/user.entity";
import { CustomError } from "../../errors/custom.error";

export function validateUserStatus(usuario: UserEntity): void {
  if (!usuario.estado) {
    throw CustomError.forbidden("Usuario inactivo");
  }

  if (!usuario.emailValidated) {
    throw CustomError.forbidden("Debes validar tu correo primero");
  }
}

export function validateApplicationAccess(
  usuario: UserEntity,
  app: UserAppAccess,
): void {
  if (!usuario.allowedApps.includes(app)) {
    throw CustomError.forbidden("No tienes acceso a esta aplicación");
  }
  if (!isRoleAllowedForApp(usuario.rol, app)) {
    throw CustomError.forbidden("Tu rol no permite acceder a esta aplicación");
  }
}

export function validateProjectAssignments(
  usuario: Partial<Omit<UserEntity, "id">>,
): void {
  if (!usuario.parkings) return;

  const assignedProjects = usuario.parkings.filter(Boolean);

  if (
    usuario.rol &&
    usuario.rol !== AUTH_ROLES.SUPER &&
    assignedProjects.length > 1
  ) {
    throw CustomError.badRequest(
      "Por ahora solo se permite un proyecto asignado para usuarios que no son super administrador",
    );
  }
}
