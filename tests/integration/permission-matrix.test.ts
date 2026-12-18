import express from "express";
import { randomUUID } from "node:crypto";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PostgresDatabase } from "../../src/data/postgres";
import { JwtPlugin } from "../../src/config/plugins/jwt.plugin";
import { AUTH_ROLE_VALUES, type UserRole } from "../../src/domain/constants/auth-roles";
import { USER_APP_VALUES, type UserAppAccess } from "../../src/domain/constants/user-apps";
import { USER_MODULES_BY_APP } from "../../src/domain/constants/user-modules";
import { isRoleAllowedForApp } from "../../src/domain/constants/app-access-policy";
import { routeInventory, type RouteAccess } from "../../src/presentation/routes/route-inventory";
import { AppRoutes } from "../../src/presentation/routes/routes";

/**
 * Every route of the inventory with no session, with each role in each app, and with a role
 * that is allowed but has no modules. Denials must come from the access middlewares (401/403);
 * allowed combinations must get past them (whatever the handler answers with fake ids and an
 * empty body). A new route is covered automatically.
 */
const tag = `t-pm-${Date.now().toString(36)}`;
const db = () => PostgresDatabase.client;
const ACCESS_DENIALS = new Set(["Acceso denegado", "Tu perfil no permite esta acción", "Esta sesión no pertenece a la aplicación requerida", "Tu rol no permite acceder a esta aplicación"]);

let server: Server;
let baseUrl = "";
const users = new Map<UserRole, string>();
const levelUsers = new Map<"view" | "edit", string>();
let noModulesUser = "";
let projectId = "";
const profiles: string[] = [];

const inventory = [...routeInventory(AppRoutes.routes)].map(([key, access]) => {
  const [method, path] = key.split(" ");
  return { key, method, path, access };
});

/** Project ids point to a real project assigned to every matrix user, so the per-project scope check passes. */
const fillParams = (path: string) => path.replace(/\/(proyectos\/):id|:proyectoId|:[A-Za-z]+/g, (match, projects?: string) =>
  projects ? `/${projects}${projectId}` : match === ":proyectoId" ? projectId : randomUUID());

/** Writes may delete the project (DELETE /api/proyectos/:id); put it and its assignments back before each one. */
const ensureProject = async () => {
  await db().proyecto.upsert({ where: { id: projectId }, update: {}, create: { id: projectId, nombre: "Matriz", coordinates: [0, 0], ciudad: "GDL", identificador: tag } });
  await db().usuarioParking.createMany({ data: [...users.values(), ...levelUsers.values(), noModulesUser].map((usuarioId) => ({ usuarioId, proyectoId: projectId })), skipDuplicates: true });
};

const call = async (method: string, path: string, token?: string) => {
  if (method !== "GET") await ensureProject();
  const url = baseUrl + fillParams(path);
  const response = await fetch(url, {
    method,
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: method === "GET" || method === "HEAD" ? undefined : "{}",
  });
  const body = await response.json().catch(() => ({})) as { message?: string };
  return { status: response.status, message: body.message ?? "" };
};

const tokenFor = async (id: string, app: UserAppAccess) => String(await JwtPlugin.generateToken({ id, app }));

const expectedDenial = (access: RouteAccess, role: UserRole, app: UserAppAccess) =>
  !isRoleAllowedForApp(role, app)
  || (access.apps !== "any" && !access.apps.includes(app))
  || (access.roles !== "any" && !access.roles.includes(role));

beforeAll(async () => {
  await PostgresDatabase.connect({ databaseUrl: process.env.DATABASE_URL!, poolMax: 4 });
  projectId = (await db().proyecto.create({ data: { nombre: "Matriz", coordinates: [0, 0], ciudad: "GDL", identificador: tag } })).id;
  const createProfile = async (app: UserAppAccess, modules: readonly string[], level?: "view" | "edit") => {
    const levels = level ? Object.fromEntries(modules.map((module) => [module, level])) : undefined;
    const row = await db().permissionProfile.create({ data: { nombre: `${tag}-${app}-${modules.length}-${level ?? "full"}`, app, modules: [...modules] as never, ...(levels ? { levels } : {}) } });
    profiles.push(row.id);
    return row.id;
  };
  const fullProfiles = await Promise.all(USER_APP_VALUES.map(async (app) => ({ app, permissionProfileId: await createProfile(app, USER_MODULES_BY_APP[app]) })));
  const createUser = async (name: string, rol: UserRole, permissions: { app: UserAppAccess; permissionProfileId: string }[]) =>
    (await db().usuario.create({ data: {
      nombre: "Matriz", apellido: name, password: "hash", rol, correo: `${tag}-${name}@example.com`, telefono: `${tag}-${name}`,
      emailValidated: true, allowedApps: [...USER_APP_VALUES], appPermissions: { create: permissions },
      parkings: { create: { proyectoId: projectId } },
    } })).id;
  for (const rol of AUTH_ROLE_VALUES) users.set(rol, await createUser(rol.toLowerCase(), rol, fullProfiles));
  noModulesUser = await createUser("sin-modulos", "ADMIN_ROLE", [{ app: "ADMIN_WEB", permissionProfileId: await createProfile("ADMIN_WEB", []) }]);
  for (const level of ["view", "edit"] as const) {
    const profilesForLevel = await Promise.all(USER_APP_VALUES.map(async (app) => ({ app, permissionProfileId: await createProfile(app, USER_MODULES_BY_APP[app], level) })));
    levelUsers.set(level, await createUser(`nivel-${level}`, "ADMIN_ROLE", profilesForLevel));
  }

  const app = express();
  app.use(express.json());
  app.use(AppRoutes.routes);
  server = app.listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

afterAll(async () => {
  await new Promise((resolve) => server.close(resolve));
  await db().usuario.deleteMany({ where: { telefono: { startsWith: tag } } });
  await db().permissionProfile.deleteMany({ where: { id: { in: profiles } } });
  await db().proyecto.deleteMany({ where: { identificador: tag } });
  await PostgresDatabase.disconnect();
});

describe("permission matrix", () => {
  it("covers every route of the inventory", () => {
    expect(inventory.length).toBeGreaterThan(100);
  });

  it("asks for credentials on every protected route", async () => {
    const failures: string[] = [];
    for (const route of inventory.filter((item) => item.access.auth !== "public")) {
      const { status } = await call(route.method, route.path);
      const expected = route.access.auth === "stripe-signature" ? [400, 401] : [401];
      if (!expected.includes(status)) failures.push(`${route.key}: ${status}`);
    }
    expect(failures).toEqual([]);
  }, 120_000);

  it("lets each role in each app through exactly where the route allows it", async () => {
    const failures: string[] = [];
    for (const route of inventory.filter((item) => item.access.auth === "session")) {
      for (const role of AUTH_ROLE_VALUES) {
        for (const app of USER_APP_VALUES) {
          const { status, message } = await call(route.method, route.path, await tokenFor(users.get(role)!, app));
          const denied = status === 403 && ACCESS_DENIALS.has(message);
          if (expectedDenial(route.access, role, app)) {
            if (!denied) failures.push(`${route.key} ${role}/${app}: expected 403, got ${status} ${message}`);
          } else if (status === 401 || denied) {
            failures.push(`${route.key} ${role}/${app}: expected access, got ${status} ${message}`);
          }
        }
      }
    }
    expect(failures).toEqual([]);
  }, 120_000);

  it("requires the route's modules for roles other than SUPER_ROLE", async () => {
    const failures: string[] = [];
    const token = await tokenFor(noModulesUser, "ADMIN_WEB");
    for (const route of inventory.filter((item) => item.access.auth === "session" && item.access.modules.length > 0)) {
      if (expectedDenial(route.access, "ADMIN_ROLE", "ADMIN_WEB")) continue;
      const { status, message } = await call(route.method, route.path, token);
      if (status !== 403 || !ACCESS_DENIALS.has(message)) failures.push(`${route.key}: ${status} ${message}`);
    }
    expect(failures).toEqual([]);
  }, 120_000);

  it("requires the route's level for roles other than SUPER_ROLE", async () => {
    const rank = { view: 0, edit: 1, full: 2 } as const;
    const failures: string[] = [];
    for (const level of ["view", "edit"] as const) {
      for (const app of USER_APP_VALUES) {
        const token = await tokenFor(levelUsers.get(level)!, app);
        for (const route of inventory.filter((item) => item.access.auth === "session" && item.access.modules.length > 0)) {
          if (expectedDenial(route.access, "ADMIN_ROLE", app)) continue;
          const belongsToApp = route.access.modules.every((group) => group.some((module) => USER_MODULES_BY_APP[app].includes(module as never)));
          if (!belongsToApp) continue;
          const { status, message } = await call(route.method, route.path, token);
          if (rank[level] < rank[route.access.level!]) {
            if (status !== 403 || message !== "Tu perfil no permite esta acción") failures.push(`${route.key} ${app}/${level}: expected level 403, got ${status} ${message}`);
          } else if (status === 401 || (status === 403 && ACCESS_DENIALS.has(message))) {
            failures.push(`${route.key} ${app}/${level}: expected access, got ${status} ${message}`);
          }
        }
      }
    }
    expect(failures).toEqual([]);
  }, 120_000);
});
