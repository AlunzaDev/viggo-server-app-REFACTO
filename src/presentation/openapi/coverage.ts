import { securityFor } from "./common";
import type { RouteAccess } from "../routes/route-inventory";

type OpenApiDoc = { paths?: object };

const METHODS = new Set(["get", "post", "put", "patch", "delete", "head", "options", "trace"]);

// "POST /api/categorias/" -> "POST /api/categorias"; "/:id" -> "/{id}"
export const toSpecKey = (inventoryKey: string): string => {
  const [method, routePath] = inventoryKey.split(" ");
  const trimmed = routePath.length > 1 ? routePath.replace(/\/$/, "") : routePath;
  return `${method} ${trimmed.replace(/:(\w+)/g, "{$1}")}`;
};

export const coverageReport = (doc: OpenApiDoc, inventory: Map<string, RouteAccess>) => {
  const documented = new Map<string, { "x-access"?: unknown; security?: unknown }>();
  for (const [specPath, item] of Object.entries(doc.paths ?? {}) as [string, object][]) {
    for (const [method, operation] of Object.entries(item)) {
      if (METHODS.has(method)) documented.set(`${method.toUpperCase()} ${specPath}`, operation as { "x-access"?: unknown; security?: unknown });
    }
  }
  const inventorySpecKeys = new Set([...inventory.keys()].map(toSpecKey));

  const undocumented: string[] = [];
  const accessMismatch: string[] = [];
  for (const [key, access] of inventory) {
    const specKey = toSpecKey(key);
    if (!documented.has(specKey)) {
      undocumented.push(key);
      continue;
    }
    const operation = documented.get(specKey);
    if (JSON.stringify(operation?.["x-access"]) !== JSON.stringify(access) ||
      JSON.stringify(operation?.security) !== JSON.stringify(securityFor(access))) accessMismatch.push(key);
  }

  return {
    undocumented,
    accessMismatch,
    documentedNotInRouter: [...documented.keys()].filter((key) => !inventorySpecKeys.has(key)),
  };
};
