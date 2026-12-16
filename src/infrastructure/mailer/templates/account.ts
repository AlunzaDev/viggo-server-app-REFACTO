import { renderMail, type RenderedMail } from "./layout";

const durationText = (ms: number) => {
  const minutes = Math.round(ms / 60_000);
  if (minutes % 60) return `${minutes} minutos`;
  const hours = minutes / 60;
  if (hours % 24) return hours === 1 ? "1 hora" : `${hours} horas`;
  const days = hours / 24;
  return days === 1 ? "1 día" : `${days} días`;
};

export function passwordResetMail(input: { url: string; ttlMs: number; name?: string | null }): RenderedMail {
  const ttl = durationText(input.ttlMs);
  const name = input.name?.trim();
  return renderMail({
    subject: "Recupera tu contraseña de Viggo",
    preheader: `El enlace vence en ${ttl}.`,
    blocks: [
      ...(name ? [{ type: "paragraph" as const, text: `Hola, ${name}.` }] : []),
      { type: "paragraph", text: "Recibimos una solicitud para cambiar la contraseña de tu cuenta de Viggo." },
      { type: "button", label: "Cambiar mi contraseña", url: input.url },
      { type: "note", text: `El enlace es de un solo uso y vence en ${ttl}.` },
      { type: "link", url: input.url },
      { type: "note", text: "Si no lo pediste, ignora este correo: tu contraseña no cambia." },
    ],
  });
}

export function emailVerificationMail(input: { url: string; ttlMs: number }): RenderedMail {
  const ttl = durationText(input.ttlMs);
  return renderMail({
    subject: "Valida tu correo de Viggo",
    preheader: "Confirma que este correo es tuyo para usar tu cuenta de Viggo.",
    blocks: [
      { type: "paragraph", text: "Confirma que este correo es tuyo para poder iniciar sesión en Viggo." },
      { type: "button", label: "Validar mi correo", url: input.url },
      { type: "note", text: `El enlace vence en ${ttl}.` },
      { type: "link", url: input.url },
      { type: "note", text: "Si no creaste una cuenta en Viggo, puedes ignorar este correo." },
    ],
  });
}
