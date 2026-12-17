import { USER_APPS } from "../../../domain/constants";
import { isRoleAllowedForApp } from "../../../domain/constants/app-access-policy";
import {
  UserEntity,
  type UserAppPermission,
} from "../../../domain/entities/auth/user.entity";
import { CustomError } from "../../../domain/errors/custom.error";
import type { PasswordHasher } from "../../../domain/ports/auth/password-hasher";
import { PermissionProfileRepository } from "../../../domain/repositories/auth/permission-profile.repository";
import { UserRepository } from "../../../domain/repositories/auth/user.repository";
import { AuthService } from "./auth.service";
import { validateProjectAssignments } from "../../../domain/policies/auth/auth-access-policy";

type SafeUser = Omit<UserEntity, "password" | "sessionVersion">;

type ResolvedAppAccess = Pick<UserEntity, "allowedApps" | "appPermissions">;

export class UserService {
  constructor(
    private readonly userRepository: UserRepository,
    private readonly permissionProfileRepository: PermissionProfileRepository,
    private readonly authService: AuthService,
    private readonly passwordHasher: PasswordHasher,
  ) {}

  async createUser(
    usuario: Omit<UserEntity, "id" | "emailValidated"> & {
      emailValidated?: boolean;
    },
  ): Promise<SafeUser> {
    await this.validateUniqueFields(undefined, usuario);
    validateProjectAssignments(usuario);
    this.validateRoleAppAccess(usuario.rol, usuario.allowedApps);

    const resolvedAppAccess = await this.resolveAppAccess(
      usuario.allowedApps,
      usuario.appPermissions,
    );

    const userCreated = await this.userRepository.create({
      ...usuario,
      ...resolvedAppAccess,
      emailValidated: usuario.emailValidated ?? false,
      password: this.passwordHasher.hash(usuario.password),
    });

    if (userCreated.emailValidated !== true) {
      await this.authService.sendEmailValidationLink(
        userCreated.id,
        userCreated.correo,
      );
    }

    return this.toSafeUser(userCreated);
  }

  async getUsers(): Promise<SafeUser[]> {
    const usuarios = await this.userRepository.getAll();

    return usuarios.map((usuario) => this.toSafeUser(usuario));
  }

  async getUserById(id: string): Promise<SafeUser> {
    const usuario = await this.userRepository.findById(id);

    if (!usuario) {
      throw CustomError.notFound("Usuario no encontrado");
    }

    return this.toSafeUser(usuario);
  }

  async updateUser(
    id: string,
    usuario: Partial<Omit<UserEntity, "id">>,
    expectedUpdatedAt?: number,
  ): Promise<SafeUser> {
    const currentUser = await this.userRepository.findById(id);

    if (!currentUser) {
      throw CustomError.notFound("Usuario no encontrado");
    }

    await this.validateUniqueFields(id, usuario);

    validateProjectAssignments({
      ...currentUser,
      ...usuario,
    });

    if (usuario.rol !== undefined || usuario.allowedApps !== undefined) {
      this.validateRoleAppAccess(
        usuario.rol ?? currentUser.rol,
        usuario.allowedApps ?? currentUser.allowedApps,
      );
    }

    const accessWasUpdated =
      usuario.allowedApps !== undefined || usuario.appPermissions !== undefined;

    const resolvedAppAccess = accessWasUpdated
      ? await this.resolveAppAccess(
          usuario.allowedApps ?? currentUser.allowedApps,
          usuario.appPermissions ?? currentUser.appPermissions,
        )
      : {};

    const userToUpdate = {
      ...usuario,
      ...resolvedAppAccess,
      password: usuario.password
        ? this.passwordHasher.hash(usuario.password)
        : undefined,
    };

    if (!userToUpdate.password) {
      delete userToUpdate.password;
    }

    const userUpdated = await this.userRepository.update(
      id,
      userToUpdate,
      expectedUpdatedAt,
    );

    if (!userUpdated) {
      throw CustomError.notFound("Usuario no encontrado");
    }

    return this.toSafeUser(userUpdated);
  }

  async updateUserStatus(id: string, estado: boolean): Promise<SafeUser> {
    const userUpdated = await this.userRepository.update(id, {
      estado,
    });

    if (!userUpdated) {
      throw CustomError.notFound("Usuario no encontrado");
    }

    return this.toSafeUser(userUpdated);
  }

  async deleteUser(id: string): Promise<SafeUser> {
    const userDeleted = await this.userRepository.delete(id);

    if (!userDeleted) {
      throw CustomError.notFound("Usuario no encontrado");
    }

    return this.toSafeUser(userDeleted);
  }

  private async validateUniqueFields(
    id: string | undefined,
    usuario: Partial<Omit<UserEntity, "id">>,
  ): Promise<void> {
    if (usuario.correo) {
      const userByCorreo = await this.userRepository.findByCorreo(
        usuario.correo,
      );

      if (userByCorreo && userByCorreo.id !== id) {
        throw CustomError.badRequest("El correo ya está registrado");
      }
    }

    if (usuario.telefono) {
      const userByTelefono = await this.userRepository.findByTelefono(
        usuario.telefono,
      );

      if (userByTelefono && userByTelefono.id !== id) {
        throw CustomError.badRequest("El teléfono ya está registrado");
      }
    }
  }


  private validateRoleAppAccess(
    role: UserEntity["rol"],
    allowedApps: UserEntity["allowedApps"],
  ): void {
    const disallowedApp = allowedApps.find(
      (app) => !isRoleAllowedForApp(role, app),
    );

    if (disallowedApp) {
      throw CustomError.badRequest("El rol Cliente solo puede usar Viggo App");
    }
  }

  private async resolveAppAccess(
    allowedApps: UserEntity["allowedApps"],
    appPermissions: UserAppPermission[],
  ): Promise<ResolvedAppAccess> {
    const allowedAppSet = new Set(allowedApps);
    const assignedApps = new Set<string>();

    const validPermissions = appPermissions.filter((permission) =>
      allowedAppSet.has(permission.app),
    );

    if (validPermissions.length !== appPermissions.length) {
      throw CustomError.badRequest(
        "Cada perfil asignado debe corresponder a una aplicación permitida",
      );
    }

    const missingWebProfile = allowedApps.find(
      (app) =>
        app !== USER_APPS.OPERATIVE_MOBILE &&
        !validPermissions.some((permission) => permission.app === app),
    );

    if (missingWebProfile) {
      throw CustomError.badRequest(
        `La aplicación ${missingWebProfile} requiere un perfil de permisos`,
      );
    }

    const resolvedPermissions = await Promise.all(
      validPermissions.map(async (permission): Promise<UserAppPermission> => {
        if (assignedApps.has(permission.app)) {
          throw CustomError.badRequest(
            "Solo puede asignarse un perfil por aplicación",
          );
        }

        assignedApps.add(permission.app);

        const profile = await this.permissionProfileRepository.findById(
          permission.permissionProfileId,
        );

        if (!profile || !profile.estado) {
          throw CustomError.badRequest(
            "Uno de los perfiles de permisos seleccionados no existe o está inactivo",
          );
        }

        if (profile.app !== permission.app) {
          throw CustomError.badRequest(
            `El perfil '${profile.nombre}' no pertenece a la aplicación ${permission.app}`,
          );
        }

        return {
          app: permission.app,
          permissionProfileId: profile.id,
        };
      }),
    );

    return {
      allowedApps,
      appPermissions: resolvedPermissions,
    };
  }

  private toSafeUser(usuario: UserEntity): SafeUser {
    const { password: _password, sessionVersion: _sessionVersion, ...safeUser } = usuario;

    return safeUser;
  }
}
