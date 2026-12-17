import { toEpochMs } from "../../helpers/epoch-ms";
import {
  isUserAppAccess,
  getInvalidUserModulesForApp,
  normalizeModuleLevels,
  normalizeUserModulesForApp,
  type ModuleLevels,
  type UserAppAccess,
  type UserModuleAccess,
} from "../../constants";
import { CustomError } from "../../errors/custom.error";

export interface PermissionProfileEntityOptions {
  id: string;
  app: UserAppAccess;
  nombre: string;
  descripcion?: string;
  modules: UserModuleAccess[];
  /** Level per module in `modules`; a module without one counts as "full". */
  levels: ModuleLevels;
  estado: boolean;
  /** Last save (epoch ms); edits send it back as `expectedUpdatedAt`. */
  updatedAt?: number;
}

export class PermissionProfileEntity {
  public id: string;
  public app: UserAppAccess;
  public nombre: string;
  public descripcion?: string;
  public modules: UserModuleAccess[];
  public levels: ModuleLevels;
  public estado: boolean;
  public updatedAt?: number;

  constructor(options: PermissionProfileEntityOptions) {
    this.id = options.id;
    this.app = options.app;
    this.nombre = options.nombre;
    this.descripcion = options.descripcion;
    this.modules = options.modules;
    this.levels = options.levels;
    this.estado = options.estado;
    this.updatedAt = options.updatedAt;
  }

  static fromObject(object: Record<string, unknown>): PermissionProfileEntity {
    const profileId = object.id ?? object._id;

    if (!profileId) {
      throw CustomError.badRequest("Missing permission profile id");
    }

    if (!isUserAppAccess(object.app)) {
      throw CustomError.badRequest("Missing or invalid permission profile app");
    }

    const nombre =
      typeof object.nombre === "string" ? object.nombre.trim() : "";

    if (!nombre) {
      throw CustomError.badRequest("Missing permission profile nombre");
    }

    if (!Array.isArray(object.modules)) {
      throw CustomError.badRequest("Módulos del perfil de permisos inválidos");
    }

    const invalidModules = getInvalidUserModulesForApp(
      object.modules,
      object.app,
    );

    if (invalidModules.length > 0) {
      throw CustomError.badRequest(
        `Permission profile contains modules invalid for ${object.app}: ${invalidModules.join(", ")}`,
      );
    }

    const modules = normalizeUserModulesForApp(object.modules, object.app);

    return new PermissionProfileEntity({
      id: String(profileId),
      app: object.app,
      nombre,
      descripcion:
        typeof object.descripcion === "string" &&
        object.descripcion.trim().length > 0
          ? object.descripcion.trim()
          : undefined,
      modules,
      levels: normalizeModuleLevels(modules, object.levels),
      estado: object.estado === undefined ? true : Boolean(object.estado),
      updatedAt: toEpochMs(object.updatedAt),
    });
  }
}
