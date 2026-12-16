/** The account emails. Both throw when the email could not be delivered. */
export interface AccountMailer {
  sendPasswordReset(input: { to: string; name?: string | null; url: string; ttlMs: number }): Promise<void>;
  sendEmailValidation(input: { to: string; url: string; ttlMs: number }): Promise<void>;
}
