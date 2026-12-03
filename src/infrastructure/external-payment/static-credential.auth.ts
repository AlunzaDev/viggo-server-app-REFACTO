import type { ProviderAuth } from "../../domain/ports/external-payment/provider-auth";

export class StaticCredentialAuth implements ProviderAuth {
  constructor(
    private readonly credential: string,
    private readonly authHeader: string | null,
  ) {}

  async headers(): Promise<Record<string, string>> {
    return this.authHeader
      ? { [this.authHeader]: this.credential }
      : { Authorization: `Bearer ${this.credential}` };
  }
}
