import { NextFunction, Request, Response } from "express";
import { ErrorService } from "../helpers/error.service";
import { GENERIC_ERROR_CODES } from "@alunzadev/viggo-contracts/api";
import { buildAuthRepository, buildPermissionProfileRepository } from "../dependencies/repositories.dependencies";
import { JwtPlugin } from "../../config/plugins/jwt.plugin";
import {
  hasUserModuleAccess,
  isRoleAllowedForApp,
  isUserAppAccess,
  isUserRole,
  normalizeUserApps,
  normalizeUserModules,
  hasModuleLevel,
  levelForMethod,
  normalizeUserParkings,
  type ModuleLevels,
  type PermissionLevel,
  type UserAppAccess,
  type UserModuleAccess,
  type UserRole,
} from "../../domain/constants";
import type { UserEntity } from "../../domain/entities/auth/user.entity";
import { CustomError } from "../../domain/errors/custom.error";
import { canAccessProject, type ProjectAccess } from "../../domain/entities/auth/project-access";

type AuthenticatedRequest = Request & {
  uid?: string;
  authApp?: UserAppAccess;
  usuario?: {
    id: string;
    nombre?: string;
    apellido?: string;
    rol: UserRole;
    parkings: string[];
    permissionProfileId?: string;
    modules: UserModuleAccess[];
    moduleLevels: ModuleLevels;
    allowedApps: UserAppAccess[];
  };
};

interface ResolvedApplicationPermissions {
  permissionProfileId?: string;
  modules: UserModuleAccess[];
  moduleLevels: ModuleLevels;
}

const authRepository = buildAuthRepository();

const permissionProfileRepository = buildPermissionProfileRepository();

const normalizeRole = (value: unknown): UserRole | null =>
  isUserRole(value) ? value : null;

const resolveApplicationPermissions = async (
  usuario: UserEntity,
  app: UserAppAccess,
): Promise<ResolvedApplicationPermissions> => {
  const appPermission = usuario.appPermissions.find(
    (permission) => permission.app === app,
  );

  if (appPermission) {
    const profile = await permissionProfileRepository.findById(
      appPermission.permissionProfileId,
    );

    if (!profile || !profile.estado) {
      throw CustomError.forbidden(
        "El perfil de permisos asignado no existe o está inactivo",
      );
    }

    if (profile.app !== app) {
      throw CustomError.forbidden(
        "El perfil de permisos asignado no pertenece a esta aplicación",
      );
    }

    return {
      permissionProfileId: profile.id,
      modules: normalizeUserModules(profile.modules),
      moduleLevels: { ...profile.levels },
    };
  }

  if (app === "OPERATIVE_MOBILE") {
    return {
      modules: [],
      moduleLevels: {},
    };
  }

  throw CustomError.forbidden(
    "No tienes un perfil de permisos asignado para esta aplicación",
  );
};

export const getAuthenticatedRequestUser = (
  req: Request,
): AuthenticatedRequest["usuario"] => (req as AuthenticatedRequest).usuario;

export const getAllowedProjectIdsFromRequest = (req: Request): string[] =>
  getAuthenticatedRequestUser(req)?.parkings ?? [];

export const isSuperAdminRequest = (req: Request): boolean =>
  getAuthenticatedRequestUser(req)?.rol === "SUPER_ROLE";

/** The parkings the authenticated user may see, for services to apply (no `req` there). */
export const projectAccessFromRequest = (req: Request): ProjectAccess => ({
  all: isSuperAdminRequest(req),
  allowed: getAllowedProjectIdsFromRequest(req),
});

export const canAccessProjectFromRequest = (
  req: Request,
  projectId: string,
): boolean => canAccessProject(projectAccessFromRequest(req), projectId);

export const ensureProjectAccessFromRequest = (
  req: Request,
  projectId: string,
): void => {
  if (!canAccessProjectFromRequest(req, projectId)) {
    throw CustomError.forbidden("No tienes acceso al proyecto solicitado");
  }
};

export class AuthMiddleware {
  static requireAuth = async (
    req: Request,
    res: Response,
    next: NextFunction,
  ) => {
    try {
      const existingAuthRequest = req as AuthenticatedRequest;

      if (
        existingAuthRequest.uid &&
        existingAuthRequest.authApp &&
        existingAuthRequest.usuario
      ) {
        return next();
      }

      const authorization = req.header("Authorization");
      const legacyToken = req.header("x-token");

      let token = legacyToken;

      if (authorization?.startsWith("Bearer ")) {
        token = authorization.slice("Bearer ".length).trim();
      }

      if (!token) {
        return ErrorService.send(res, 401, "Token no proporcionado", GENERIC_ERROR_CODES.UNAUTHORIZED);
      }

      const payload = await JwtPlugin.validateToken(token);

      if (!payload || typeof payload !== "object") {
        return ErrorService.send(res, 401, "Sesión inválida", GENERIC_ERROR_CODES.UNAUTHORIZED);
      }

      const tokenPayload = payload as {
        id?: unknown;
        app?: unknown;
        sv?: unknown;
      };

      const userId = String(tokenPayload.id ?? "").trim();
      const tokenApp = tokenPayload.app;

      if (!userId || !isUserAppAccess(tokenApp)) {
        return ErrorService.send(res, 401, "Sesión inválida", GENERIC_ERROR_CODES.UNAUTHORIZED);
      }

      const usuario = await authRepository.findById(userId);

      if (!usuario) {
        return ErrorService.send(res, 401, "Usuario no encontrado", GENERIC_ERROR_CODES.UNAUTHORIZED);
      }

      // Tokens issued before the version existed carry no "sv" and count as version 0.
      if ((Number.isInteger(tokenPayload.sv) ? Number(tokenPayload.sv) : 0) !== (usuario.sessionVersion ?? 0)) {
        return ErrorService.send(res, 401, "Tu sesión ya no es válida; inicia sesión de nuevo", GENERIC_ERROR_CODES.UNAUTHORIZED);
      }

      if (!usuario.estado) {
        return ErrorService.send(res, 403, "Usuario inactivo", GENERIC_ERROR_CODES.FORBIDDEN);
      }

      if (!usuario.emailValidated) {
        return ErrorService.send(res, 403, "Debes validar tu correo primero", GENERIC_ERROR_CODES.FORBIDDEN);
      }

      const normalizedRole = normalizeRole(usuario.rol);

      if (!normalizedRole) {
        return ErrorService.send(res, 403, "Rol inválido", GENERIC_ERROR_CODES.FORBIDDEN);
      }

      if (!isRoleAllowedForApp(normalizedRole, tokenApp)) {
        return ErrorService.send(res, 403, "Tu rol no permite acceder a esta aplicación", GENERIC_ERROR_CODES.FORBIDDEN);
      }

      const normalizedAllowedApps = normalizeUserApps(usuario.allowedApps);

      if (!normalizedAllowedApps.includes(tokenApp)) {
        return ErrorService.send(res, 403, "Acceso a la aplicación revocado", GENERIC_ERROR_CODES.FORBIDDEN);
      }

      const resolvedPermissions = await resolveApplicationPermissions(
        usuario,
        tokenApp,
      );

      const authRequest = req as AuthenticatedRequest;

      authRequest.uid = usuario.id;
      authRequest.authApp = tokenApp;
      authRequest.usuario = {
        id: usuario.id,
        nombre: usuario.nombre,
        apellido: usuario.apellido,
        rol: normalizedRole,
        parkings: normalizeUserParkings(usuario.parkings),
        permissionProfileId: resolvedPermissions.permissionProfileId,
        modules: resolvedPermissions.modules,
        moduleLevels: resolvedPermissions.moduleLevels,
        allowedApps: normalizedAllowedApps,
      };

      return next();
    } catch (error) {
      return ErrorService.handleApiError(error, res);
    }
  };

  static requireApps = (...allowedApps: UserAppAccess[]) => {
    const middleware = (req: Request, res: Response, next: NextFunction) => {
      const authRequest = req as AuthenticatedRequest;

      if (!authRequest.uid || !authRequest.authApp) {
        return ErrorService.send(res, 401, "No autorizado", GENERIC_ERROR_CODES.UNAUTHORIZED);
      }

      if (!allowedApps.includes(authRequest.authApp)) {
        return ErrorService.send(res, 403, "Esta sesión no pertenece a la aplicación requerida", GENERIC_ERROR_CODES.FORBIDDEN);
      }

      return next();
    };
    return Object.defineProperty(middleware, "allowedApps", { value: Object.freeze([...allowedApps]) });
  };

  static requireRoles = (...allowedRoles: UserRole[]) => {
    const middleware = (req: Request, res: Response, next: NextFunction) => {
      const authRequest = req as AuthenticatedRequest;

      if (!authRequest.usuario) {
        return ErrorService.send(res, 401, "No autorizado", GENERIC_ERROR_CODES.UNAUTHORIZED);
      }

      if (!allowedRoles.includes(authRequest.usuario.rol)) {
        return ErrorService.send(res, 403, "Acceso denegado", GENERIC_ERROR_CODES.FORBIDDEN);
      }

      return next();
    };
    return Object.defineProperty(middleware, "allowedRoles", { value: Object.freeze([...allowedRoles]) });
  };

  static protectSuperUser = async (
    req: Request,
    res: Response,
    next: NextFunction,
  ) => {
    const actor = getAuthenticatedRequestUser(req);
    if (!actor) return ErrorService.send(res, 401, "No autorizado", GENERIC_ERROR_CODES.UNAUTHORIZED);
    if (actor.rol === "SUPER_ROLE") return next();

    if (req.body?.rol === "SUPER_ROLE") {
      return ErrorService.send(res, 403, "Solo un super administrador puede asignar SUPER_ROLE", GENERIC_ERROR_CODES.FORBIDDEN);
    }

    const targetId = String(req.params.id ?? "").trim();
    if (!targetId) return next();

    const target = await authRepository.findById(targetId);
    if (target?.rol === "SUPER_ROLE") {
      return ErrorService.send(res, 403, "Solo un super administrador puede modificar esta cuenta", GENERIC_ERROR_CODES.FORBIDDEN);
    }

    return next();
  };

  static requireModules = (...allowedModules: UserModuleAccess[]) => {
    return AuthMiddleware.requireModuleLevelForMethod(undefined, ...allowedModules);
  };

  static requireModuleLevel = (level: PermissionLevel, ...allowedModules: UserModuleAccess[]) =>
    AuthMiddleware.requireModuleLevelForMethod(level, ...allowedModules);

  private static requireModuleLevelForMethod = (fixedLevel: PermissionLevel | undefined, ...allowedModules: UserModuleAccess[]) => {
    const middleware = (req: Request, res: Response, next: NextFunction) => {
      const authRequest = req as AuthenticatedRequest;

      if (!authRequest.usuario) {
        return ErrorService.send(res, 401, "No autorizado", GENERIC_ERROR_CODES.UNAUTHORIZED);
      }

      if (allowedModules.length === 0) {
        return next();
      }

      if (authRequest.usuario.rol === "SUPER_ROLE") {
        return next();
      }

      const usuario = authRequest.usuario;
      const userModules = normalizeUserModules(authRequest.usuario.modules);
      const level = fixedLevel ?? levelForMethod(req.method);

      const hasAccess = allowedModules.some((module) =>
        hasUserModuleAccess(userModules, module) && hasModuleLevel(usuario.moduleLevels, module, level),
      );

      if (!hasAccess) {
        const hasModule = allowedModules.some((module) => hasUserModuleAccess(userModules, module));
        if (hasModule) return ErrorService.send(res, 403, "Tu perfil no permite esta acción", GENERIC_ERROR_CODES.FORBIDDEN);
        return ErrorService.send(res, 403, "Acceso denegado", GENERIC_ERROR_CODES.FORBIDDEN);
      }

      return next();
    };
    Object.defineProperty(middleware, "allowedModules", { value: Object.freeze([...allowedModules]) });
    if (fixedLevel) Object.defineProperty(middleware, "requiredModuleLevel", { value: fixedLevel });
    return middleware;
  };
}
