import { escapeHtml } from "./html";
import type { MailMessage } from "./mail.types";

const list = (value: string | string[] | undefined) =>
  (Array.isArray(value) ? value : value ? [value] : []).join(", ");

/** MAILER_REDIRECT_TO: everything reaches one inbox, without copies, showing the original recipients. */
export function redirectMessage(message: MailMessage, redirectTo: string): MailMessage {
  const original = [list(message.to), message.cc?.length ? `cc: ${list(message.cc)}` : ""]
    .filter(Boolean)
    .join(" | ");
  const notice = `Correo de desarrollo. Destinatarios originales: ${original}`;
  const banner = `<p style="margin:0;padding:8px 12px;background:#fff3cd;color:#664d03;font-family:Arial,Helvetica,sans-serif;font-size:13px">${escapeHtml(notice)}</p>`;
  // In a full document the notice goes inside <body>; a function keeps "$" in the content literal.
  const html = /<body[^>]*>/i.test(message.html)
    ? message.html.replace(/<body[^>]*>/i, (tag) => `${tag}${banner}`)
    : `${banner}${message.html}`;
  return {
    ...message,
    to: [redirectTo],
    cc: undefined,
    subject: `[DEV -> ${list(message.to)}] ${message.subject}`,
    text: `${notice}\n\n${message.text}`,
    html,
  };
}
