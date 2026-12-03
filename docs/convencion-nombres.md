# Convención de nombres

VIGGO separa el idioma del código del idioma de sus contratos. Esta regla se aplica a todo archivo nuevo y a cualquier nombre que se toque.

## En inglés

- Archivos y carpetas: `user.service.ts`, `project.datasource.ts`, `ticket-context.error.ts`.
- Clases, interfaces y tipos: `UserService`, `ProjectEntity`, `ModuleRepository`.
- Funciones, métodos, parámetros y variables: `getUserById`, `buildProjectRepository`, `currentUser`.
- Constantes: `MODULE_TYPES`, `MODULE_TYPE_CAPABILITIES`.

## En español

- Rutas HTTP: `/api/usuarios`, `/api/proyectos`, `/api/modulos`.
- Campos JSON y de base de datos: `usuario`, `proyectoId`, `moduloId`, `nombre`, `correo`.
- Mensajes, comentarios y documentación.
- Modelos y columnas Prisma, incluidas sus correspondencias `@@map` y `@map`.
- Valores persistidos como `SUPER_ROLE`, `ADMIN_WEB` y los tipos de módulo.

## Lo que nunca se renombra

Un refactor nominal no cambia rutas, campos JSON, modelos Prisma, tablas, columnas ni catálogos. Los accesos generados como `prisma.usuario`, `Prisma.ModuloCreateInput` y `Prisma.ProyectoGetPayload` permanecen iguales. Tampoco cambian los identificadores publicados mediante `.meta({ id: "ProjectResponse" })`, aunque la variable TypeScript que contiene el esquema sí pueda renombrarse.

## Diccionario

| Español | Inglés |
|---|---|
| Usuario | User |
| Proyecto | Project |
| Modulo | Module |
| Submodulo | Submodule |
| Boleto / boletos | Ticket / tickets |
| Rol, solo en nombres de código | Role |
| Pension, PensionPass | Se conservan; ya son inglés válido |

## Antes y después

| Antes | Después |
|---|---|
| `UsuarioService`, `UsuarioController`, `UsuarioRepository` | `UserService`, `UserController`, `UserRepository` |
| `ProyectoService`, `ProyectoEntity`, `ProyectoDatasource` | `ProjectService`, `ProjectEntity`, `ProjectDatasource` |
| `ModuloCrudService`, `ModuloEntity`, `ModuloRepository` | `ModuleCrudService`, `ModuleEntity`, `ModuleRepository` |
| `ModuloTipo`, `parseModuloTipo`, `MODULO_TIPOS` | `ModuleType`, `parseModuleType`, `MODULE_TYPES` |
| `BoletoContextError`, `BoletoContextErrorFactory` | `TicketContextError`, `TicketContextErrorFactory` |
| `usuario.service.ts`, `proyecto.openapi.ts`, `modulo.prisma-mapper.ts` | `user.service.ts`, `project.openapi.ts`, `module.prisma-mapper.ts` |
| `emailTheme.ts`, `resetPasswordEmailHtml.ts` | `email-theme.ts`, `reset-password-email.html.ts` |

## Archivos, carpetas y orden

Los archivos y carpetas usan kebab-case: minúsculas y palabras separadas por guiones. No se usa camelCase, PascalCase ni guion bajo.

El orden es tipo, módulo, submódulo y archivo:

```text
domain/dtos/auth/update-user.dto.ts
domain/entities/parking/module.entity.ts
application/services/parking/module-crud.service.ts
```

Las reglas puras van en `domain/policies/<module>/`; la orquestación en `application/services/<module>/`; los adaptadores en `infrastructure/`; y HTTP en `presentation/`. Consulta [arquitectura.md](arquitectura.md) para las dependencias permitidas.
