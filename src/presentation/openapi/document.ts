import { readFileSync } from "node:fs";
import path from "node:path";
import {
  OpenAPIRegistry,
  OpenApiGeneratorV31,
} from "@asteasolutions/zod-to-openapi";
import { ApiErrorSchema, securitySchemes } from "./common";
import {
  authDocs,
  userDocs,
  permissionProfileDocs,
} from "../routes/auth/auth.openapi";
import { healthDocs } from "../routes/health/health.openapi";
import { systemDocs } from "./system.openapi";

import { pensionDocs } from "../routes/pension/pension.openapi";
import { mobileDocs } from "../routes/mobile/mobile.openapi";
import { paymentDocs } from "../routes/payments/payments.openapi";
import { externalPaymentDocs } from "../routes/external-payment/external-payment.openapi";

import { syncDocs } from "../routes/sync/sync.openapi";
import { installationsDocs } from "../routes/installations/installations.openapi";
import { localProjectsDocs } from "../routes/local-projects/local-projects.openapi";
import { heartbeatDocs } from "../routes/heartbeat/heartbeat.openapi";
import { projectDocs } from "../routes/parking/project.openapi";
import { paymentProviderDocs } from "../routes/parking/payment-provider.openapi";
import { moduleDocs } from "../routes/parking/module.openapi";
import { incidentDocs } from "../routes/incidents/incidents.openapi";
import { mobileOperationAdminDocs } from "../routes/mobile/mobile-operation-admin.openapi";
import { pushDocs } from "../routes/push/push.openapi";
import { releasesDocs } from "../routes/releases/releases.openapi";
import { dashboardDocs } from "../routes/dashboard/dashboard.openapi";
import { statisticsDocs } from "../routes/statistics/statistics.openapi";
import { occupancyDocs } from "../routes/occupancy/occupancy.openapi";

export type ApiDocs = (registry: OpenAPIRegistry) => void;
const MODULE_DOCS: ApiDocs[] = [
  authDocs,
  userDocs,
  permissionProfileDocs,
  healthDocs,
  systemDocs,
  pensionDocs,
  mobileDocs,
  paymentDocs,
  externalPaymentDocs,
  syncDocs,
  installationsDocs,
  localProjectsDocs,
  heartbeatDocs,
  projectDocs,
  paymentProviderDocs,
  moduleDocs,
  incidentDocs,
  mobileOperationAdminDocs,
  pushDocs,
  releasesDocs,
  dashboardDocs,
  statisticsDocs,
  occupancyDocs,
];

export const buildOpenApiDocument = (modules: ApiDocs[] = MODULE_DOCS) => {
  const registry = new OpenAPIRegistry();
  for (const [name, scheme] of Object.entries(securitySchemes))
    registry.registerComponent("securitySchemes", name, scheme);
  registry.register("ApiError", ApiErrorSchema);
  for (const register of modules) register(registry);
  const { version } = JSON.parse(
    readFileSync(path.join(__dirname, "../../../package.json"), "utf8"),
  ) as { version: string };
  return new OpenApiGeneratorV31(registry.definitions).generateDocument({
    openapi: "3.1.0",
    info: {
      title: "VIGGO ADMINISTRATIVO API",
      version,
      description: "Contrato HTTP de VIGGO. Los errores JSON usan ApiError.",
    },
    servers: [{ url: "/" }],
  });
};
let cached: ReturnType<typeof buildOpenApiDocument> | undefined;
export const openApiDocument = () => (cached ??= buildOpenApiDocument());
