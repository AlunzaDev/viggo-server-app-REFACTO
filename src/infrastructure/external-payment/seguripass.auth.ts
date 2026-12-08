import { CustomError } from "../../domain/errors/custom.error";
import type { ProviderAuth } from "../../domain/ports/external-payment/provider-auth";
import { providerAccessError } from "../../domain/policies/external-payment/external-payment-policy";

interface SeguripassCredentials {
  clientId: string;
  clientSecret: string;
  clientLocationId: string;
  terminalId?: string;
}

const text = (value: unknown) => typeof value === "string" ? value.trim() : "";

export const parseSeguripassCredentials = (credential: string): SeguripassCredentials => {
  let value: unknown;
  try { value = JSON.parse(credential); }
  catch { throw new Error("La credencial Seguripass debe ser JSON"); }
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("La credencial Seguripass debe ser JSON");
  const source = value as Record<string, unknown>;
  const parsed = {
    clientId: text(source.clientId),
    clientSecret: text(source.clientSecret),
    clientLocationId: text(source.clientLocationId),
    terminalId: text(source.terminalId) || undefined,
  };
  if (!parsed.clientId || !parsed.clientSecret || !parsed.clientLocationId) {
    throw new Error("La credencial Seguripass requiere clientId, clientSecret y clientLocationId");
  }
  return parsed;
};

/** OAuth client_credentials token, cached per facility and renewed before its 30 minute expiry. */
export class SeguripassAuth implements ProviderAuth {
  private readonly credentials: SeguripassCredentials;
  private accessToken = "";
  private expiresAt = 0;
  private pending?: Promise<string>;

  constructor(
    credential: string,
    private readonly baseUrl: string,
    private readonly facilityId: string,
    private readonly timeoutMs = 8000,
    private readonly now = Date.now,
  ) {
    this.credentials = parseSeguripassCredentials(credential);
    if (!facilityId.trim()) throw new Error("Seguripass requiere facilityId");
  }

  async headers() {
    if (!this.accessToken || this.expiresAt - this.now() <= 60_000) {
      this.pending ??= this.requestToken().finally(() => { this.pending = undefined; });
      this.accessToken = await this.pending;
    }
    return { Authorization: `Bearer ${this.accessToken}` };
  }

  invalidate() {
    this.accessToken = "";
    this.expiresAt = 0;
  }

  private async requestToken() {
    const base = new URL(this.baseUrl.endsWith("/") ? this.baseUrl : `${this.baseUrl}/`);
    const url = new URL("auth/token", base);
    try {
      const response = await fetch(url, {
        method: "POST",
        redirect: "error",
        signal: AbortSignal.timeout(this.timeoutMs),
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          grantType: "client_credentials",
          clientId: this.credentials.clientId,
          clientSecret: this.credentials.clientSecret,
          clientLocationId: this.credentials.clientLocationId,
          facilityId: this.facilityId,
          ...(this.credentials.terminalId ? { terminalId: this.credentials.terminalId } : {}),
        }),
      });
      const body = await response.json() as Record<string, unknown>;
      if (!response.ok) {
        const code = text((body.error as Record<string, unknown> | undefined)?.code);
        const accessError = response.status < 500 && response.status !== 429 ? providerAccessError(code) : null;
        throw accessError ?? new Error(code || `HTTP ${response.status}`);
      }
      const token = text(body.accessToken);
      const expiresIn = Number(body.expiresIn);
      if (body.tokenType !== "Bearer" || !token || !Number.isInteger(expiresIn) || expiresIn <= 0) throw new Error("Invalid token response");
      this.expiresAt = this.now() + expiresIn * 1000;
      return token;
    } catch (error) {
      if (error instanceof CustomError) throw error;
      throw new CustomError(503, "No fue posible autenticar con Seguripass", "EXTERNAL_PROVIDER_UNAVAILABLE");
    }
  }
}
