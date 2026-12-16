export type MailAttachment = {
  filename: string;
  content: Buffer;
  contentType: string;
  /** With a cid the attachment can be shown inside the HTML (<img src="cid:...">). */
  cid?: string;
  contentDisposition?: "attachment" | "inline";
};

export type MailKind = "password_reset" | "email_verification";

export type MailMessage = {
  /** For the mail log: which email this is. */
  kind: MailKind;
  to: string | string[];
  cc?: string[];
  subject: string;
  text: string;
  html: string;
  attachments?: MailAttachment[];
};

export type OutgoingMail = Omit<MailMessage, "kind"> & { from: string };

export type MailReceipt = {
  messageId: string | null;
  /** Recipients the server refused (the others did get the email). */
  rejected: string[];
  attempts: number;
};

export type MailLogEntry = {
  kind: MailKind;
  recipients: string[];
  cc: string[];
  redirectedTo: string | null;
  subject: string;
  status: "sent" | "failed";
  attempts: number;
  rejected: string[];
  messageId: string | null;
  errorCode: string | null;
  responseCode: number | null;
  errorMessage: string | null;
  durationMs: number;
};

export interface MailLog {
  record(entry: MailLogEntry): Promise<void>;
}

export interface MailTransport {
  send(mail: OutgoingMail): Promise<{ messageId: string | null; rejected: string[] }>;
  verify?(): Promise<void>;
  close?(): void;
}

/** Where the Mailer reports what it cannot throw: queue failures and mail log failures. */
export type MailerLogger = {
  info(message: string, ...meta: unknown[]): void;
  error(message: string, ...meta: unknown[]): void;
};
