export interface ProviderAuth {
  headers(): Promise<Record<string, string>>;
}
