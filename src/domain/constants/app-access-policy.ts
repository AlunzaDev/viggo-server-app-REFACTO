import { AUTH_ROLES, type UserRole } from "./auth-roles";
import { USER_APPS, type UserAppAccess } from "./user-apps";

const WEB_ROLES = new Set<UserRole>([AUTH_ROLES.ADMIN, AUTH_ROLES.SUPER]);

export const isRoleAllowedForApp = (
  role: UserRole,
  app: UserAppAccess,
): boolean => {
  if (app === USER_APPS.OPERATIVE_MOBILE) return true;
  return WEB_ROLES.has(role);
};
