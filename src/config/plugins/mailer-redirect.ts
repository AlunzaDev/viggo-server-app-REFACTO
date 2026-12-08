const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** MAILER_REDIRECT_TO: in development every email goes to this address instead. Never allowed in production. */
export const parseMailerRedirect = (value: string, isProd: boolean): string => {
  const redirectTo = value.trim();
  if (!redirectTo) return "";
  if (isProd) throw new Error("MAILER_REDIRECT_TO is not allowed in production: it would send customer emails elsewhere.");
  if (!EMAIL.test(redirectTo)) throw new Error("MAILER_REDIRECT_TO must be a single email address.");
  return redirectTo;
};

/** Recipient and subject actually used; the original recipient stays visible in the subject. */
export const redirectedEmail = (to: string | string[], subject: string, redirectTo: string) =>
  redirectTo
    ? { to: redirectTo, subject: `[para: ${Array.isArray(to) ? to.join(", ") : to}] ${subject}` }
    : { to, subject };
