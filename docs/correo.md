# Correo

La API manda dos correos: recuperación de contraseña y validación de correo. Todo sale por un solo `Mailer` (`src/infrastructure/mailer/`), según la guía de correo del equipo.

## Variables

| Variable | Qué hace | Por defecto |
|---|---|---|
| `MAIL_DRIVER` | `smtp` manda de verdad; `console` solo escribe el correo en el log. En producción tiene que ser `smtp`. | `console` |
| `MAIL_FROM` | Remitente. Usa la misma cuenta que autentica o el proveedor lo manda a spam. | `Viggo <SMTP_USER>` |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE` | Servidor SMTP. Con `MAIL_DRIVER=smtp`, `SMTP_HOST` es obligatorio. | `465`, `true` |
| `SMTP_USER`, `SMTP_PASS` | Cuenta del SMTP (en Gmail, una contraseña de aplicación). | |
| `MAIL_RATE_LIMIT` | Correos por segundo como máximo (1 a 100). | `5` |
| `MAILER_REDIRECT_TO` | Solo en desarrollo: todo llega a esta dirección, sin copias, con `[DEV -> destinatario]` en el asunto y un aviso arriba. Con `PROD=true` la API no arranca si está puesta. | |

La API no arranca con una combinación que perdería correos o los mandaría a quien no debe.

## Cómo se manda

- Reintenta los errores pasajeros (4xx, conexión caída) hasta 3 intentos; un 5xx o credenciales malas no se reintentan.
- Si el correo no sale, la petición responde 500 "No se pudo enviar el correo", sin detalles del SMTP.
- Al arrancar con SMTP se revisa la conexión y el resultado va al log; no tumba la API.
- Al apagar se espera a que se vacíe la cola de correos en segundo plano (hasta 5 s) y se cierra el SMTP.

## Bitácora (`mail_logs`)

Una fila por envío, exitoso o fallido: tipo, destinatarios originales, a dónde se redirigió, asunto, estado, intentos, código y mensaje de error, y duración. Sirve para responder "¿le llegó el correo a fulano?" sin entrar a los logs. El trabajo de retención la depura a los 180 días (`RETENTION_MAIL_LOGS_DAYS`, ver [retencion.md](retencion.md)).

```sql
SELECT created_at, kind, recipients, status, attempts, error_code, error_message
FROM mail_logs WHERE 'ana@example.com' = ANY(recipients) ORDER BY created_at DESC LIMIT 20;
```

## Plantillas y vista previa

Las plantillas están en `src/infrastructure/mailer/templates/`: `renderMail` arma el HTML (tablas con estilos en línea, modo claro, logo adjunto por `cid`) y el texto plano desde los mismos bloques.

Con `PROD=false`, `GET /api/dev/mail-preview` lista los correos con datos de ejemplo; `/:tipo` muestra el HTML y `?format=text` el texto. El logo va adjunto al correo, así que en la vista previa sale roto. Esa ruta no existe en producción ni está en el contrato.

## Probar un envío real

Una vez por cambio que toque correos: `MAIL_DRIVER=smtp` con la cuenta real y `MAILER_REDIRECT_TO` con tu correo, y pide cada correo desde la web. Revisa que llegue a Principal, con el logo, y que se vea bien en Gmail de escritorio y de celular.
