import { ConnectionHistoryQuerySchema } from "../../src/domain/dtos/heartbeat/connection-history-query.dto";
import { DashboardQuerySchema } from "../../src/domain/dtos/dashboard/dashboard-query.dto";
import { requireIdempotencyKey } from "../../src/presentation/middlewares/idempotency-key.middleware";
import express, { type Request, type Response } from "express";
import type { ZodType } from "zod";
import { validate } from "../../src/presentation/middlewares/validate.middleware";
import { normalizeUserBody } from "../../src/presentation/middlewares/user-body.middleware";
import { RegisterUserSchema } from "../../src/domain/dtos/auth/register-user.dto";
import { LoginEmailSchema } from "../../src/domain/dtos/auth/login-email.dto";
import { LoginPhoneSchema } from "../../src/domain/dtos/auth/login-phone.dto";
import { ForgotPasswordSchema } from "../../src/domain/dtos/auth/forgot-password.dto";
import { ResetPasswordSchema } from "../../src/domain/dtos/auth/reset-password.dto";
import { ResendValidationEmailSchema } from "../../src/domain/dtos/auth/resend-validation-email.dto";
import { CreateUserSchema } from "../../src/domain/dtos/auth/create-user.dto";
import { CreatePermissionProfileSchema } from "../../src/domain/dtos/auth/create-permission-profile.dto";
import { CreateModuleSchema } from "../../src/domain/dtos/parking/create-module.dto";
import { CreateProjectSchema } from "../../src/domain/dtos/parking/create-project.dto";
import { ProjectListQuerySchema } from "../../src/domain/dtos/parking/project-list-query.dto";
import { CreatePaymentProviderSchema } from "../../src/domain/dtos/parking/payment-provider.dto";
import { normalizeProjectBody } from "../../src/presentation/middlewares/project-body.middleware";
import type { AddressInfo } from "node:net";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { envs } from "../../src/config";
import { StripePlugin } from "../../src/config/plugins/stripe.plugin";
import { CustomError } from "../../src/domain/errors/custom.error";
import { ModuloCrudService } from "../../src/application/services/parking/modulo-crud.service";
import { OperationalIncidentService } from "../../src/application/services/incidents/operational-incident.service";
import { AuthController } from "../../src/presentation/routes/auth/auth.controller";
import { UsuarioController } from "../../src/presentation/routes/auth/usuario.controller";
import { PermissionProfileController } from "../../src/presentation/routes/auth/permission-profile.controller";
import { ModuloController } from "../../src/presentation/routes/parking/modulo.controller";
import { ProyectoController } from "../../src/presentation/routes/parking/proyecto.controller";
import { PaymentProviderController } from "../../src/presentation/routes/parking/payment-provider.controller";
import { OperationalIncidentController } from "../../src/presentation/routes/incidents/operational-incident.controller";
import { MobileOperationAdminController } from "../../src/presentation/routes/mobile/mobile-operation-admin.controller";
import { StripeWebhookController } from "../../src/presentation/routes/payments/stripe-webhook.controller";
import { StripePaymentController } from "../../src/presentation/routes/payments/stripe-payment.controller";
import { PaymentHistoryController } from "../../src/presentation/routes/payments/payment-history.controller";
import { ConnectionHistoryController } from "../../src/presentation/routes/heartbeat/connection-history.controller";
import { StatisticsController } from "../../src/presentation/routes/statistics/statistics.controller";
import { DashboardController } from "../../src/presentation/routes/dashboard/dashboard.controller";
import { PushController } from "../../src/presentation/routes/push/push.controller";
import { externalPaymentRoutes } from "../../src/presentation/routes/payments/external-payment.routes";

vi.mock("../../src/presentation/dependencies/repositories.dependencies", () => ({
  buildAuthRepository: () => ({}),
  buildPermissionProfileRepository: () => ({}),
}));
vi.mock("../../src/presentation/dependencies/external-payments.dependencies", () => ({
  buildExternalPaymentService: vi.fn(),
}));

const stub = <T>(value: object = {}): T => value as unknown as T;
const request = (overrides: Record<string, unknown> = {}): Request => stub({
  body: {}, params: {}, query: {}, header: () => undefined, ...overrides,
});
const response = () => {
  const json = vi.fn((value: unknown) => value);
  const send = vi.fn((value: unknown) => value);
  const status = vi.fn().mockReturnValue({ json, send });
  const res: Response = stub({ status, json, req: { method: "POST", originalUrl: "/api/test" } });
  return { res, status, json, send };
};
const body = (status: number, message: string, code: string) => ({
  ok: false, message, error: message, code, statusCode: status, details: null,
});
const assertError = (reply: ReturnType<typeof response>, status: number, message: string, code: string) => {
  expect(reply.status).toHaveBeenLastCalledWith(status);
  expect(reply.json).toHaveBeenCalledTimes(1);
  expect(reply.json).toHaveBeenCalledWith(body(status, message, code));
};
type Handler = (req: Request, res: Response) => Promise<unknown>;
const assertHandlerError = async (handler: Handler, req: Request, status: number, message: string, code: string) => {
  const reply = response();
  await handler(req, reply.res);
  assertError(reply, status, message, code);
};

const assertValidationError = async (schema: ZodType, handler: Handler, message: string, normalizeUser = false, options: { query?: string; project?: boolean } = {}) => {
  const app = express();
  app.use(express.json());
  if (normalizeUser) app.use(normalizeUserBody());
  if (options.project) app.use(normalizeProjectBody());
  if (options.query !== undefined) app.get("/", validate({ query: schema }), handler);
  else app.post("/", validate({ body: schema }), handler);
  const server = await new Promise<ReturnType<typeof app.listen>>((resolve) => {
    const listening = app.listen(0, "127.0.0.1", () => resolve(listening));
  });
  try {
    const port = (server.address() as AddressInfo).port;
    const reply = await fetch(`http://127.0.0.1:${port}/${options.query ?? ""}`, options.query !== undefined ? undefined : {
      method: "POST", headers: { "Content-Type": "application/json" }, body: "{}",
    });
    expect(reply.status).toBe(400);
    expect(await reply.json()).toEqual({
      ...body(400, message, "VALIDATION_ERROR"),
      details: { fields: expect.arrayContaining([expect.objectContaining({ message })]) },
    });
  } finally {
    server.closeAllConnections();
    await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
};

const originalWebhookSecret = envs.STRIPE_WEBHOOK_SECRET;
beforeEach(() => { envs.STRIPE_WEBHOOK_SECRET = "whsec_test"; });
afterEach(() => {
  envs.STRIPE_WEBHOOK_SECRET = originalWebhookSecret;
  vi.restoreAllMocks();
});

describe("Errores HTTP de autenticación y usuarios", () => {
  const auth = new AuthController(stub());
  it.each([
    ["registerUser", RegisterUserSchema, auth.registerUser, "'nombre' es requerido"],
    ["loginCorreo", LoginEmailSchema, auth.loginCorreo, "El correo es obligatorio"],
    ["loginTelefono", LoginPhoneSchema, auth.loginTelefono, "El teléfono es obligatorio"],
    ["forgotPassword", ForgotPasswordSchema, auth.forgotPassword, "'correo' es requerido"],
    ["resetPassword", ResetPasswordSchema, auth.resetPassword, "'token' es requerido"],
    ["resendValidationEmail", ResendValidationEmailSchema, auth.resendValidationEmail, "'correo' es requerido"],
  ] as const)("%s devuelve el mensaje original del DTO", async (_name, schema, handler, message) => {
    await assertValidationError(schema, handler, message);
  });

  it("conserva el 401 de renovación sin sesión", async () => {
    await assertHandlerError(auth.renewToken, request(), 401, "Sesión inválida", "UNAUTHORIZED");
  });

  it("conserva la página HTML de enlace expirado", async () => {
    const html = "<html>Enlace expirado</html>";
    const controller = new AuthController(stub({ getResetPasswordPage: vi.fn().mockResolvedValue({ statusCode: 400, html }) }));
    const reply = response();
    await controller.renderResetPasswordPage(request({ params: { token: "expirado" } }), reply.res);
    expect(reply.status).toHaveBeenCalledWith(400);
    expect(reply.send).toHaveBeenCalledWith(html);
    expect(reply.json).not.toHaveBeenCalled();
  });

  it("valida un usuario antes de invocar el servicio", async () => {
    const createUsuario = vi.fn();
    const controller = new UsuarioController(stub({ createUsuario }));
    await assertValidationError(CreateUserSchema, controller.createUsuario, "'nombre' es requerido", true);
    expect(createUsuario).not.toHaveBeenCalled();
  });

  it("valida el DTO de perfil de permisos", async () => {
    const controller = new PermissionProfileController(stub());
    await assertValidationError(CreatePermissionProfileSchema, controller.createProfile, "'app' no es una aplicación válida");
  });

  it("distingue el filtro app inválido de la validación del DTO", async () => {
    const controller = new PermissionProfileController(stub());
    await assertHandlerError(controller.getProfiles, request({ query: { app: "otra" } }), 400, "'app' no es una aplicación válida", "BAD_REQUEST");
  });
});

describe("Errores HTTP de módulos, proyectos y proveedores", () => {
  it("valida un DTO real de módulo", async () => {
    const createModulo = vi.fn();
    const controller = new ModuloController(stub({ createModulo }));
    await assertValidationError(CreateModuleSchema, controller.createModulo, "'nombre' es requerido");
    expect(createModulo).not.toHaveBeenCalled();
  });

  it("conserva el 403 de ModuloCrudService con texto en español", async () => {
    const findById = vi.fn();
    const service = new ModuloCrudService(stub(), stub({ findById }));
    const controller = new ModuloController(service);
    const req = request({ body: CreateModuleSchema.parse({ nombre: "Entrada", proyecto: "otro", tipo: "ENTRADA", identificador: "ENT-1" }) });
    await assertHandlerError(controller.createModulo, req, 403, "Acceso denegado", "FORBIDDEN");
    expect(findById).not.toHaveBeenCalled();
  });

  it("conserva la validación manual del estado", async () => {
    const controller = new ModuloController(stub());
    await assertHandlerError(controller.updateModuloStatus, request({ body: { estado: "true" } }), 400, "'estado' debe ser boolean", "BAD_REQUEST");
  });

  it("valida el DTO de creación de proyecto", async () => {
    const controller = new ProyectoController(stub());
    await assertValidationError(CreateProjectSchema, controller.createProyecto, "'nombre' es requerido", false, { project: true });
  });

  it("valida los filtros de proyectos", async () => {
    const controller = new ProyectoController(stub());
    await assertValidationError(ProjectListQuerySchema, controller.getProyectos, "'estado' debe ser boolean", false, { query: "?estado=otro" });
  });

  it("valida un DTO de proveedor de pago", async () => {
    const controller = new PaymentProviderController(stub());
    await assertValidationError(CreatePaymentProviderSchema, controller.create, "'nombre' es requerido");
  });
});

describe("Errores HTTP de administración y consultas", () => {
  it("conserva el filtro inválido de incidencias", async () => {
    const controller = new OperationalIncidentController(stub());
    await assertHandlerError(controller.list, request({ query: { status: "otro" } }), 400, "status invalido", "BAD_REQUEST");
  });

  it("conserva el 404 de una incidencia inexistente", async () => {
    vi.spyOn(OperationalIncidentService, "resolve").mockResolvedValue(null);
    const controller = new OperationalIncidentController(stub());
    await assertHandlerError(controller.resolve, request({ params: { incidentKey: "otra" } }), 404, "Incidente no encontrado o ya resuelto", "NOT_FOUND");
  });

  it("conserva el 404 de una operación no reactivable", async () => {
    const controller = new MobileOperationAdminController(stub({ reactivate: vi.fn().mockResolvedValue(null) }));
    await assertHandlerError(controller.reactivate, request({ params: { operationId: "otra" } }), 404, "Operacion no encontrada o no reactivable", "NOT_FOUND");
  });

  it("valida la consulta del historial de conexiones", async () => {
    const controller = new ConnectionHistoryController(stub());
    await assertValidationError(ConnectionHistoryQuerySchema, controller.list, "'proyecto' no es válido", false, { query: "?proyecto=otro" });
  });

  it("no consulta estadísticas cuando faltan métricas", async () => {
    const run = vi.fn();
    const controller = new StatisticsController(stub({ run }));
    await assertHandlerError(controller.query, request(), 400, "Indica al menos una métrica en 'metricas'", "VALIDATION_ERROR");
    expect(run).not.toHaveBeenCalled();
  });

  it("valida el periodo del dashboard", async () => {
    const controller = new DashboardController(stub(), stub());
    await assertValidationError(DashboardQuerySchema, controller.getMetrics, "Selecciona un período válido de hasta 366 días", false, { query: "" });
  });

  it("traduce el error de autenticación de avisos push", async () => {
    const controller = new PushController(stub());
    await assertHandlerError(controller.subscribe, request(), 401, "No autorizado", "UNAUTHORIZED");
  });
});

describe("Errores HTTP de pagos", () => {
  it("conserva el 401 del historial", async () => {
    const controller = new PaymentHistoryController(stub());
    await assertHandlerError(controller.getHistory, request(), 401, "No autorizado", "UNAUTHORIZED");
  });

  it("conserva el 400 de la clave de idempotencia", async () => {
    const controller = new StripePaymentController(stub());
    const reply = response();
    const req = request({ uid: "usuario" });
    const next = vi.fn();
    await requireIdempotencyKey()(req, reply.res, next);
    if (next.mock.calls.length) await controller.createPaymentIntent(req, reply.res);
    assertError(reply, 400, "Idempotency-Key invalida", "BAD_REQUEST");
  });

  it("conserva el cuerpo exitoso del historial", async () => {
    const result = { payments: [], total: 0 };
    const controller = new PaymentHistoryController(stub({ getHistory: vi.fn().mockResolvedValue(result) }));
    const reply = response();
    await controller.getHistory(request({ uid: "usuario" }), reply.res);
    expect(reply.status).toHaveBeenCalledWith(200);
    expect(reply.json).toHaveBeenCalledWith(result);
  });

  it("conserva el 400 del webhook sin configuración o firma", async () => {
    const controller = new StripeWebhookController(stub(), stub());
    await assertHandlerError(controller.handle, request(), 400, "Webhook no configurado", "BAD_REQUEST");
  });

  const signedRequest = () => request({ header: () => "firma-de-prueba" });
  const mockEvent = (event: object) => vi.spyOn(StripePlugin, "client", "get").mockReturnValue(stub({
    webhooks: { constructEvent: vi.fn().mockReturnValue(event) },
  }));

  it("conserva 400 y traduce la firma inválida de Stripe", async () => {
    const invalidSignature = Object.assign(new Error("No signatures found"), { type: "StripeSignatureVerificationError" });
    vi.spyOn(StripePlugin, "client", "get").mockReturnValue(stub({ webhooks: {
      constructEvent: vi.fn().mockImplementation(() => { throw invalidSignature; }),
    } }));
    const controller = new StripeWebhookController(stub(), stub());
    await assertHandlerError(controller.handle, signedRequest(), 400, "Firma del webhook inválida", "BAD_REQUEST");
  });

  it("conserva el 400 y traduce el error de configuración de Stripe", async () => {
    vi.spyOn(StripePlugin, "client", "get").mockImplementation(() => {
      throw new Error("SECRET_STRIPE_KEY is required to use StripePlugin.");
    });
    const controller = new StripeWebhookController(stub(), stub());
    await assertHandlerError(controller.handle, signedRequest(), 400, "Falta la clave secreta de Stripe", "BAD_REQUEST");
  });

  it("conserva el 400 de un rechazo interno del webhook", async () => {
    mockEvent({ type: "payment_intent.succeeded", data: { object: { metadata: { type: "external" } } } });
    const controller = new StripeWebhookController(stub(), stub());
    await assertHandlerError(controller.handle, signedRequest(), 400, "Manejador de pagos externos no disponible", "BAD_REQUEST");
  });

  it("mantiene el 400 incluso cuando el servicio del webhook lanza un 503", async () => {
    mockEvent({ type: "payment_intent.succeeded", data: { object: { metadata: { type: "external" } } } });
    const acceptSucceeded = vi.fn().mockRejectedValue(CustomError.serviceUnavailable("Proveedor no disponible"));
    const controller = new StripeWebhookController(stub(), stub(), stub({ acceptSucceeded }));
    await assertHandlerError(controller.handle, signedRequest(), 400, "Proveedor no disponible", "BAD_REQUEST");
  });

  it("conserva el 200 del webhook ignorado", async () => {
    mockEvent({ type: "payment_intent.succeeded", data: { object: { metadata: { type: "external" } } } });
    const acceptSucceeded = vi.fn().mockRejectedValue(CustomError.notFound("Orden no encontrada"));
    const controller = new StripeWebhookController(stub(), stub(), stub({ acceptSucceeded }));
    const reply = response();
    await controller.handle(signedRequest(), reply.res);
    expect(reply.status).toHaveBeenCalledWith(200);
    expect(reply.json).toHaveBeenCalledWith({ received: true, ignored: true });
  });

  it("devuelve 401 en la ruta de pagos externos sin usuario", async () => {
    const get = vi.fn();
    const app = express();
    app.use(externalPaymentRoutes(stub({ get })));
    const server = await new Promise<ReturnType<typeof app.listen>>((resolve) => {
      const listening = app.listen(0, "127.0.0.1", () => resolve(listening));
    });
    try {
      const port = (server.address() as AddressInfo).port;
      const reply = await fetch(`http://127.0.0.1:${port}/orders/test`);
      expect(reply.status).toBe(401);
      expect(await reply.json()).toEqual(body(401, "No autorizado", "UNAUTHORIZED"));
      expect(get).not.toHaveBeenCalled();
    } finally {
      server.closeAllConnections();
      await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
    }
  });
});
