export interface ProviderAuth {
  headers(): Promise<Record<string, string>>;
  /** Drop a cached access token after a provider answers INVALID_TOKEN. */
  invalidate?(): void;
}
