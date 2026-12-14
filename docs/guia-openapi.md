# Guía: documentar un endpoint nuevo

El contrato OpenAPI 3.1 de VIGGO se genera en `src/presentation/openapi/document.ts`. Consulta `/api/docs` para la referencia interactiva y `/api/openapi.json` para el documento JSON. No edites el JSON generado ni mantengas una segunda descripción manual.

## 1. Definir y reutilizar esquemas Zod

Define los esquemas de entrada en `src/domain/dtos/<modulo>/` y reutiliza los helpers de `shared/zod.ts`. Aplica `validate` en la ruta después de autenticación, permisos y carga de archivos. Si el DTO transforma datos, publica un esquema HTTP de entrada con identidad propia que compruebe la entrada contra el DTO real.

Los esquemas de salida deben ser estrictos y representar el JSON serializado. Declara campos opcionales o nulos tal como salen, excluye datos internos y secretos, y no relajes un esquema para ocultar una diferencia. En respuestas analíticas grandes se permite describir objetos anidados como registros, pero la forma principal debe ser exacta.

## 2. Registrar la operación

En `<modulo>.openapi.ts`, usa `defineRoute`, `ACCESS` y los helpers de `src/presentation/openapi/common.ts`. El acceso debe coincidir con el router: `public`, `session`, `installation`, `link-token` o `stripe-signature`, incluidas aplicaciones, roles y módulos.

```ts
registry.registerPath(defineRoute({
  method: "get",
  path: "/api/ejemplos/{id}",
  tags: ["Ejemplos"],
  summary: "Consultar ejemplo",
  access: ACCESS.session,
  request: { params: idParams("id") },
  errors: [404],
  responses: { 200: jsonResponse(ExampleSchema, "Ejemplo encontrado") },
}));
```

Usa `/{id}` en OpenAPI aunque Express use `/:id`. Importa el registrador en `document.ts`. Declara los estados reales y el medio correcto de cada respuesta, incluidos CSV, HTML o respuestas sin cuerpo. `defineRoute` agrega los errores comunes.

## 3. Probar respuestas reales

Las pruebas usan Vitest y PostgreSQL. En pruebas de contrato, sustituye `fetch` por `fetchContract` de `tests/support/contract.ts`; este resuelve el path publicado y valida una copia de la respuesta con Ajv 2020-12. `expectContract` permite comprobar además un esquema Zod explícito sin consumir la respuesta original.

Prueba éxito, errores esperados, sesión ausente, permisos y ausencia de datos sensibles. Usa exclusivamente la base PostgreSQL de pruebas y mocks para efectos externos. No arranques la API contra una base real.

## 4. Verificar

```powershell
npm run typecheck
npm run lint
npm test
```

`tests/unit/openapi.test.ts` exige un documento válido, cobertura total y acceso coherente entre Express y OpenAPI, sin excepciones. Revisa también que no haya líneas de más de 200 caracteres en archivos OpenAPI y que ningún esquema publique contraseñas, credenciales de proveedor o tokens de recuperación.

## 5. Listas

Toda lista de registros responde `{ items, total }`, con `page` y `limit` opcionales; sin ellos se devuelve completa (`listResponse` en `application/services/shared/pagination-query.ts`). `tests/unit/list-contract.test.ts` recorre el OpenAPI y falla si un `GET` responde un arreglo suelto o un objeto con arreglos que no sea exactamente `{ items, total }`.

Excepciones (respuestas con colecciones que no son una lista de registros):

| Ruta | Por qué |
|---|---|
| `GET /api/mobile/*` (proyectos, pensiones, tickets, pagos, pases y movimientos) | Pendiente de la #111: se cambian junto con la app Flutter |
| `GET /api/sync/configuration/{proyectoId}` | Snapshot de configuración con varias colecciones para OPERATIVA |
| `GET /api/sync/access-snapshot/{proyectoId}` | Snapshot de usuarios y perfiles para OPERATIVA |
| `GET /api/heartbeat` | Resumen de monitoreo agrupado por proyecto |
| `GET /api/proyectos/{id}/tarifa` | Tarifa vigente con su historial de versiones |
| `GET /api/push/preferencias` | Preferencias de avisos del usuario por proyecto |
| `GET /api/dashboard` y `GET /api/estadisticas` | Reportes compuestos |
| `GET /api/ocupacion` y `GET /api/ocupacion/{proyectoId}/hoy` | Resúmenes de ocupación por proyecto y por hora |

Para agregar una excepción hay que anotarla aquí y en `NOT_LISTS` de la prueba, con su razón.
