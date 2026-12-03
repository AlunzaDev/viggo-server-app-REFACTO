export interface TokenSigner {
  generateToken(payload: string | object | Buffer, duration?: number): Promise<unknown>;
}
