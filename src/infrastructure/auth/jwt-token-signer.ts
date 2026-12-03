import { JwtPlugin } from "../../config/plugins/jwt.plugin";
import type { TokenSigner } from "../../domain/ports/auth/token-signer";

export class JwtTokenSigner implements TokenSigner {
  generateToken(payload: string | object | Buffer, duration?: number): Promise<unknown> {
    return JwtPlugin.generateToken(payload, duration);
  }
}
