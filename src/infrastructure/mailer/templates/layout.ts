import { escapeHtml } from "../html";

export const VIGGO_COLOR = "#2f7d46";
const HEADER_COLOR = "#102019";

/** cid of the logo attachment the account emails carry (see account.ts). */
export const LOGO_CID = "viggo-logo";

export type MailBlock =
  | { type: "paragraph"; text: string }
  | { type: "button"; label: string; url: string }
  /** "If the button does not work": the link as text (plain text already carries it with the button). */
  | { type: "link"; url: string }
  | { type: "note"; text: string };

export type RenderedMail = { subject: string; html: string; text: string };

const FONT = "Arial,Helvetica,sans-serif";
const FOOTER = "Enviado desde Viggo. No respondas a este correo.";

const safeUrl = (url: string) => (/^https?:\/\//i.test(url) ? url : "#");

/** Paragraphs split by a blank line; single line breaks are kept. */
const paragraphHtml = (text: string, style: string) =>
  text
    .split(/\n{2,}/)
    .map((block) => `<p style="${style}">${escapeHtml(block).replace(/\n/g, "<br>")}</p>`)
    .join("");

function blockHtml(block: MailBlock): string {
  switch (block.type) {
    case "paragraph":
      return paragraphHtml(block.text, "margin:0 0 14px");
    case "note":
      return paragraphHtml(block.text, "margin:0 0 12px;color:#667085;font-size:13px");
    case "link": {
      const url = escapeHtml(safeUrl(block.url));
      return `<p style="margin:0 0 14px;color:#667085;font-size:13px">Si el botón no funciona, copia y pega este enlace en tu navegador:<br><a href="${url}" style="color:${VIGGO_COLOR};word-break:break-all">${url}</a></p>`;
    }
    case "button": {
      const url = escapeHtml(safeUrl(block.url));
      return `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:6px 0 20px"><tr><td bgcolor="${VIGGO_COLOR}" style="border-radius:8px;background:${VIGGO_COLOR}"><a href="${url}" target="_blank" style="display:inline-block;padding:12px 24px;font-family:${FONT};font-size:15px;font-weight:bold;color:#ffffff;text-decoration:none;border-radius:8px">${escapeHtml(block.label)}</a></td></tr></table>`;
    }
  }
}

function blockText(block: MailBlock): string | null {
  switch (block.type) {
    case "paragraph":
    case "note":
      return block.text;
    case "button":
      return `${block.label}: ${safeUrl(block.url)}`;
    case "link":
      return null;
  }
}

/** Base template: tables and inline styles (Gmail, Outlook, phones), light mode only. */
export function renderMail(input: {
  subject: string;
  /** What the inbox shows before the email is opened. */
  preheader: string;
  blocks: MailBlock[];
}): RenderedMail {
  const body = input.blocks.map(blockHtml).join("");
  const html = `<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light">
<meta name="supported-color-schemes" content="light">
<title>${escapeHtml(input.subject)}</title>
</head>
<body style="margin:0;padding:0;background:#f3f6f4">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;mso-hide:all">${escapeHtml(input.preheader)}</div>
<div style="margin:0;padding:24px 12px;background:#f3f6f4;font-family:${FONT};color:#172033">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;margin:0 auto;border-collapse:separate;background:#ffffff;border:1px solid #e4e7ec;border-radius:12px;overflow:hidden">
<tr><td align="center" bgcolor="${HEADER_COLOR}" style="padding:22px 24px;background:${HEADER_COLOR}"><img src="cid:${LOGO_CID}" alt="Viggo" width="40" height="40" style="display:block;width:40px;height:40px;margin:0 auto 8px;border:0"><div style="font-size:20px;font-weight:bold;letter-spacing:3px;color:#ffffff">VIGGO</div></td></tr>
<tr><td style="padding:24px 24px 10px;font-size:15px;line-height:1.55">${body}</td></tr>
<tr><td style="padding:14px 24px;background:#f9fafb;color:#667085;font-size:12px;text-align:center">${escapeHtml(FOOTER)}</td></tr>
</table>
</div>
</body>
</html>`;
  const text = [...input.blocks.map(blockText), FOOTER]
    .filter((part): part is string => Boolean(part))
    .join("\n\n");
  return { subject: input.subject, html, text };
}
