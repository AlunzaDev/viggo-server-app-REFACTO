type SmtpErrorLike = {
  message?: string;
  code?: string;
  responseCode?: number;
  permanent?: boolean;
};

/** Errors without an answer from the server that usually fix themselves. */
const TRANSIENT_CODES = new Set(["ECONNECTION", "ETIMEDOUT", "ESOCKET", "EDNS"]);

/** A failed delivery; `permanent` says whether retrying the same email can help. */
export class MailDeliveryError extends Error {
  constructor(
    message: string,
    readonly permanent: boolean,
    readonly code: string | null,
    readonly responseCode: number | null,
    readonly attempts: number,
  ) {
    super(message);
    this.name = "MailDeliveryError";
  }
}

/** RFC 5321: 4xx and 503 are transient, any other 5xx is final. A bad password never gets better. */
export function isTransient(error: unknown): boolean {
  const smtp = (error ?? {}) as SmtpErrorLike;
  if (smtp.code === "EAUTH") return false;
  if (typeof smtp.permanent === "boolean") return !smtp.permanent;
  if (typeof smtp.responseCode === "number") return smtp.responseCode < 500 || smtp.responseCode === 503;
  return TRANSIENT_CODES.has(smtp.code ?? "");
}

export function toDeliveryError(error: unknown, attempts: number): MailDeliveryError {
  if (error instanceof MailDeliveryError) return error;
  const smtp = (error ?? {}) as SmtpErrorLike;
  return new MailDeliveryError(
    smtp.message || "No se pudo enviar el correo",
    !isTransient(error),
    smtp.code ?? null,
    typeof smtp.responseCode === "number" ? smtp.responseCode : null,
    attempts,
  );
}
