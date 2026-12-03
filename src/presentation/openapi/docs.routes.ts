import { Router } from "express";
import { openApiDocument } from "./document";

const SCALAR_VERSION = "1.86.1";
const SCALAR_INTEGRITY = "sha384-v1p/+OBXCeOjkLrNN8uhg7ZOlv9i0cnHZzvLyo2n6tk/P+xsqdL3Lqj89PT3V1Ly";

const DOCS_HTML = `<!doctype html>
<html lang="es">
  <head>
    <meta charset="utf-8">
    <meta name="referrer" content="no-referrer">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>VIGGO ADMINISTRATIVO API</title>
  </head>
  <body>
    <script id="api-reference" data-url="/api/openapi.json" data-configuration='{"showDeveloperTools":"never"}'></script>
    <script src="https://cdn.jsdelivr.net/npm/@scalar/api-reference@${SCALAR_VERSION}/dist/browser/standalone.js" crossorigin integrity="${SCALAR_INTEGRITY}"></script>
  </body>
</html>`;

export const docsRoutes = (): Router => {
  const router = Router();
  router.get("/openapi.json", (_req, res) => {
    res.json(openApiDocument());
  });
  router.get("/docs", (_req, res) => {
    res.type("html").send(DOCS_HTML);
  });
  return router;
};
