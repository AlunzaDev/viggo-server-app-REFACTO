# Arquitectura del código

Cada capa conoce solo a las de adentro. Las reglas de negocio no dependen de Express ni de Prisma. Esta organización aplica en ADMINISTRATIVO y OPERATIVO; las excepciones se discuten y documentan antes de introducirlas.

Para publicar y probar contratos HTTP, consulta [la guía de OpenAPI](guia-openapi.md).
Para nombres de código, contratos y archivos, consulta [la convención de nombres](convencion-nombres.md).

## Capas

```text
presentation -> application -> domain <- infrastructure
      |                                      ^
      +--------- arma las dependencias ------+
```

| Carpeta | Qué va | Qué no va |
|---|---|---|
| `domain/entities`, `domain/dtos` | Entidades y validación de entrada: cada DTO es un esquema zod (`XSchema`) con su tipo (`XDto = z.infer<typeof XSchema>`); los helpers comunes están en `domain/dtos/shared/zod.ts`. | Express, Prisma, disco, variables de entorno. |
| `domain/datasources`, `domain/repositories` | Contratos abstractos de acceso a datos. | Implementaciones. |
| `domain/ports` | Contratos para dependencias externas: `PasswordHasher`, `TokenSigner`, `EmailSender`, `PaymentProvider`. | Adaptadores concretos. |
| `domain/policies/<módulo>` | Reglas de negocio puras: cálculos, validaciones y decisiones con todos sus datos por parámetro. | Repositorios, reloj del sistema, red, estado mutable. |
| `domain/errors`, `domain/helpers` | `CustomError` y utilidades puras. | Dependencias técnicas de otras capas. |
| `application/services/<módulo>` | Casos de uso: cargan datos por contratos de domain, aplican policies y coordinan efectos. | HTTP, Prisma, adaptadores concretos. |
| `infrastructure/datasources` | Consultas Prisma/SQL y transformación de filas en entidades. | Reglas de negocio. |
| `infrastructure/repositories` | Implementaciones que delegan en datasources. | Decisiones de negocio. |
| `infrastructure/auth`, `infrastructure/email`, `infrastructure/payments`, `infrastructure/external-payment` | Implementaciones de contratos externos del dominio. | Dependencias de application o presentation. |
| `presentation/routes/<módulo>/*.controller.ts` | Recibe `req.body`, `req.query` y `req.params` ya validados, llama al servicio y responde. No vuelve a validar. | Reglas de negocio, consultas a la base. |
| `presentation/routes/<módulo>/*.routes.ts` | Rutas y middlewares; `validate({ params, query, body })` va después de auth y de multer. | Handlers, construcción de servicios, consultas. |
| `presentation/dependencies` | Composición de datasources, repositorios, adaptadores, servicios y controllers (`buildXController()`). | Lógica de negocio. |
| `presentation/middlewares` | Autenticación, permisos, carga de archivos, normalización de campos multipart, `validate` (400 `VALIDATION_ERROR` con `details.fields`) y `requireIdempotencyKey`. | Casos de uso. |
| `config/plugins` | Configuración y utilidades técnicas, incluidos adaptadores de librerías. | Reglas de negocio. |

Las policies no ejecutan efectos: los servicios deciden cuándo invocarlas y coordinan las operaciones mediante las interfaces del dominio. `presentation/dependencies` conecta dichas interfaces con sus implementaciones; `repositories.dependencies.ts` importa de infrastructure.

## Qué se puede importar

`no-restricted-imports` en `eslint.config.mjs` comprueba estas restricciones con `npm run lint`. Las pruebas pueden importar lo que necesiten.

| Capa | No puede importar |
|---|---|
| `domain` | `application`, `infrastructure`, `presentation`, `data`, `config`, `generated`; tampoco `express`, `@prisma/client`, `@prisma/adapter-pg`, `@prisma/*`, `pg`, `stripe`, `multer`, `jsonwebtoken`, `bcryptjs`, `nodemailer`. |
| `application` | `infrastructure`, `presentation`, `data`, `generated`; tampoco `express`, `@prisma/client`, `@prisma/adapter-pg`, `@prisma/*`, `pg`, `stripe`, `nodemailer`, `bcryptjs`, `jsonwebtoken`, `web-push`. De `config` solo las variables de entorno (`envs`) y las plantillas de correo (`config/html`); nunca los plugins de bcrypt, JWT, Stripe ni imágenes. |
| `infrastructure` | `application`, `presentation`. |
| `config`, `data` | `presentation`. |
| `presentation` | Sin restricciones de capas en lint: aquí se arman las dependencias. Los controladores no consultan directamente la base. |

Los plugins `bcrypt.plugin`, `jwt.plugin`, `stripe.plugin`, `project-image.plugin` y `user-image.plugin` están explícitamente prohibidos en application, con mensajes propios. Para dependencias externas se usan contratos de domain.

## El camino de una petición

Ejemplo: inicio de sesión por correo.

1. La ruta de autenticación dirige la petición a `presentation/routes/auth/auth.controller.ts`.
2. `presentation/dependencies/auth.dependencies.ts` arma `AuthController` con `AuthService`, el repositorio, `EmailService`, `BcryptPasswordHasher` y `JwtTokenSigner`.
3. `application/services/auth/auth.service.ts`, método `loginCorreo`, carga el usuario por `AuthRepository.findByCorreo` y aplica `validateUserStatus` y `validateApplicationAccess` de `domain/policies/auth/auth-access-policy.ts`. Usa los contratos de autenticación para verificar la contraseña y firmar el token.
4. `infrastructure/repositories/auth/auth.repository.impl.ts` implementa `domain/repositories/auth/auth.repository.ts` y delega en el datasource.
5. `infrastructure/datasources/auth/auth.datasource.postgres.ts` implementa `domain/datasources/auth/auth.datasource.ts` y accede a PostgreSQL. El controlador responde con el resultado del servicio.

Los errores de negocio se expresan con `CustomError`. `ErrorService.handleApiError` los traduce al código HTTP y al formato común de `@alunzadev/viggo-contracts/api`: `{ ok: false, message, code, statusCode, details }`, más `error` (copia de `message`) mientras la app Flutter y la expendedora migran. Ningún controller ni middleware arma un error a mano; los errores que escapan de una ruta `/api` los atrapa `errorHandlerMiddleware`, y una ruta `/api` inexistente responde 404 `NOT_FOUND`. Los datos extra de un caso especial van en `details`. Un error inesperado responde 500 con un mensaje genérico, sin detalles, y el error original solo va al log. Si el servicio necesita distinguir respuestas exitosas (200 frente a 202), devuelve ese dato; el controlador no lo decide.

## Campos desconocidos en el body

`validate({ body })` responde 400 `VALIDATION_ERROR` con "Campos no permitidos: x" cuando el cuerpo trae un campo que el esquema no declara (los que llegan como `undefined` no cuentan). Un esquema `z.looseObject` los acepta a propósito.

Rutas que los descartan en lugar de rechazarlos (`unknownBody: "ignore"`):

| Ruta | Por qué |
|---|---|
| `POST/PATCH /api/usuarios` | Formulario multipart de la web: manda campos de control (`clearImage`, `estado`) que el normalizador o otra ruta resuelven. |
| `POST/PATCH /api/proyectos` | Formulario multipart: manda `id` y `clearImage`. |
| `POST/PATCH /api/payment-providers` | Formulario multipart con el logo. |
| `POST /api/sync/installation-requests`, `/heartbeat-snapshot`, `/events` | Las instalaciones de OPERATIVO pueden ir una versión adelante y mandar campos nuevos; la nube no debe rechazarlos. |

## Registros (logger)

Todo registro pasa por `logger` (`src/config/plugins/logger.plugin.ts`): `logger.debug`, `info`, `warn` y `error`, con fecha y nivel. `LOG_LEVEL` (por defecto `info`) decide desde qué nivel se escribe, y las llaves sensibles de los objetos (`password`, `token`, `secret`, `authorization`, `cookie` y similares) salen como `[oculto]`. ESLint prohíbe `console` en `src` fuera del logger. application puede importar `logger` de config, igual que `envs`.

## Sesiones

El token es un JWT que el cliente manda como `Authorization: Bearer` (o `x-token`). No se usa cookie httpOnly porque los mismos tokens los usan la app Flutter y la expendedora, que no manejan cookies; las webs lo guardan en el navegador.

Para poder revocarlos, cada usuario tiene `session_version`. El token lleva ese número en `sv` y `requireAuth` responde 401 si no coincide. Cambiar o restablecer la contraseña (también cuando la cambia un administrador) lo incrementa, así que todos los tokens anteriores dejan de servir. Un token sin `sv` cuenta como versión 0. Desactivar al usuario o quitarle la aplicación también corta el acceso, porque `requireAuth` lee el usuario en cada petición.

## Dónde va cada archivo

| Es... | Va en |
|---|---|
| Una regla de negocio sin datos externos | `domain/policies/<módulo>/<tema>-policy.ts` |
| Una prueba unitaria de una policy | `tests/unit/policies/<módulo>/<tema>-policy.test.ts` (Vitest) |
| Una entidad o validación de entrada | `domain/entities/<módulo>/` o `domain/dtos/<módulo>/` |
| Un contrato de datos | `domain/repositories/<módulo>/` o `domain/datasources/<módulo>/` |
| Un contrato para una dependencia externa | `domain/ports/<tema>/` |
| Un caso que carga datos y aplica reglas | `application/services/<módulo>/` |
| Una consulta a PostgreSQL | `infrastructure/datasources/` |
| Un adaptador de red, correo, pagos o autenticación | `infrastructure/<tema>/`, con su contrato en domain |
| Un middleware HTTP | `presentation/middlewares/` |
| Una ruta o controlador | `presentation/routes/<módulo>/` |
| La construcción de dependencias | `presentation/dependencies/` |

## Repositorios

La mayoría reenvía al datasource. Se conservan para depender de un contrato del dominio y poder combinar fuentes en el futuro. Un repositorio no tiene lógica de negocio: una decisión pura va en una policy y la coordinación de datos y efectos en el servicio.

## Excepción: módulos de lectura agregada

Estadísticas (`docs/estadisticas.md`) usa un solo puerto, `MetricsReader` (`domain/statistics`), implementado en `infrastructure/statistics` con una consulta SQL por métrica. No pasa por datasource + repositorio porque devuelve números agregados por PostgreSQL. Un módulo de reportes de solo lectura puede seguir ese modelo.

## Módulo nuevo: lista de verificación

1. Entidad en domain y esquemas zod de entrada en `domain/dtos/<módulo>/`, conectados con `validate(...)` en las rutas.
2. Contratos del datasource y repositorio en domain, si requiere persistencia; otros contratos externos en `domain/ports`.
3. Implementaciones en infrastructure.
4. Reglas puras en `domain/policies/<módulo>` y pruebas Vitest en `tests/unit/policies/<módulo>`. Si una regla necesita acceso a datos o al reloj, el servicio obtiene esos datos y coordina su aplicación.
5. Servicio en `application/services/<módulo>`, con dependencias por constructor y sin adaptadores concretos.
6. Controller y routes en `presentation/routes/<módulo>`.
7. `buildXController()` en `presentation/dependencies`.
8. Pruebas de integración con PostgreSQL real (`tests/integration`) para los casos de uso y permisos de las rutas.
9. Ejecutar `npm run typecheck`, `npm run lint` y `npm test` (niveles y reglas en [pruebas.md](pruebas.md)).

Excepciones conocidas: `server.ts` conecta la base al arrancar y `routes/health` consulta el estado de la conexión; ambos usan `PostgresDatabase` directamente porque ese es su propósito.
