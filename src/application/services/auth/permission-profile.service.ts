import { normalizeModuleLevels, type UserAppAccess } from "../../../domain/constants";
import { PermissionProfileEntity } from "../../../domain/entities/auth/permission-profile.entity";
import { CustomError } from "../../../domain/errors/custom.error";
import { PermissionProfileRepository } from "../../../domain/repositories/auth/permission-profile.repository";
import { UserRepository } from "../../../domain/repositories/auth/user.repository";
import { getModuleLevelsError, validateModulesForApp } from "../../../domain/policies/auth/permission-profile-policy";

export class PermissionProfileService {
  constructor(
    private readonly repository: PermissionProfileRepository,
    private readonly userRepository: UserRepository,
  ) {}

  async createProfile(
    profile: Omit<PermissionProfileEntity, "id">,
  ): Promise<PermissionProfileEntity> {
    validateModulesForApp(profile.app, profile.modules);

    await this.validateUniqueName(undefined, profile.app, profile.nombre);

    return this.repository.create(profile);
  }

  async getProfiles(app?: UserAppAccess): Promise<PermissionProfileEntity[]> {
    return this.repository.getAll(app);
  }

  async getProfileById(id: string): Promise<PermissionProfileEntity> {
    const profile = await this.repository.findById(id);

    if (!profile) {
      throw CustomError.notFound("Perfil de permisos no encontrado");
    }

    return profile;
  }

  async updateProfile(
    id: string,
    profile: Partial<Omit<PermissionProfileEntity, "id" | "app">>,
    actorId?: string,
    expectedUpdatedAt?: number,
  ): Promise<PermissionProfileEntity> {
    const currentProfile = await this.repository.findById(id);

    if (!currentProfile) {
      throw CustomError.notFound("Perfil de permisos no encontrado");
    }

    if (profile.nombre) {
      await this.validateUniqueName(id, currentProfile.app, profile.nombre);
    }

    if (profile.modules !== undefined) {
      validateModulesForApp(currentProfile.app, profile.modules);
    }

    const changes = { ...profile };

    // Modules that stay keep their level; new ones start as "full".
    if (profile.modules !== undefined || profile.levels !== undefined) {
      const modules = profile.modules ?? currentProfile.modules;
      const levelsError = profile.levels && getModuleLevelsError(profile.levels, modules);
      if (levelsError) {
        throw CustomError.badRequest(levelsError);
      }
      changes.levels = normalizeModuleLevels(modules, { ...currentProfile.levels, ...profile.levels });
    }

    // Deactivating the profile the requester uses would lock them out of every route.
    if (profile.estado === false && currentProfile.estado && actorId) {
      const actor = await this.userRepository.findById(actorId);
      if (actor?.appPermissions.some((permission) => permission.permissionProfileId === id)) {
        throw CustomError.conflict("No puedes desactivar el perfil con el que entras", undefined, "OWN_PROFILE_DEACTIVATION");
      }
    }

    const updated = await this.repository.update(id, changes, expectedUpdatedAt);

    if (!updated) {
      throw CustomError.notFound("Perfil de permisos no encontrado");
    }

    return updated;
  }

  async deleteProfile(id: string): Promise<PermissionProfileEntity> {
    const profile = await this.repository.findById(id);

    if (!profile) {
      throw CustomError.notFound("Perfil de permisos no encontrado");
    }

    const usuarios = await this.userRepository.getAll();

    const profileIsAssigned = usuarios.some(
      (usuario) =>
        usuario.appPermissions.some(
          (permission) => permission.permissionProfileId === id,
        ),
    );

    if (profileIsAssigned) {
      throw CustomError.badRequest(
        "No se puede eliminar el perfil porque hay usuarios asignados a él",
      );
    }

    const deleted = await this.repository.delete(id);

    if (!deleted) {
      throw CustomError.notFound("Perfil de permisos no encontrado");
    }

    return deleted;
  }


  private async validateUniqueName(
    id: string | undefined,
    app: UserAppAccess,
    nombre: string,
  ): Promise<void> {
    const existing = await this.repository.findByNombre(app, nombre);

    if (existing && existing.id !== id) {
      throw CustomError.badRequest(
        "Ya existe un perfil con ese nombre para la aplicación seleccionada",
      );
    }
  }
}
