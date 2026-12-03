import { bcryptPlugin } from "../../config/plugins/bcrypt.plugin";
import type { PasswordHasher } from "../../domain/ports/auth/password-hasher";

export class BcryptPasswordHasher implements PasswordHasher {
  hash(password: string): string {
    return bcryptPlugin.hash(password);
  }

  compare(password: string, hash: string): boolean {
    return bcryptPlugin.compare(password, hash);
  }
}
