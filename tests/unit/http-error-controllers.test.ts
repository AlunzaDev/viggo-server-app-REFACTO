import { validate } from "../../src/presentation/middlewares/validate.middleware";
import { requireIdempotencyKey } from "../../src/presentation/middlewares/idempotency-key.middleware";
import { CreatePensionSchema } from "../../src/domain/dtos/pension/create-pension.dto";
import { CreatePensionPassSchema } from "../../src/domain/dtos/pension/create-pension-pass.dto";
import { SyncEventSchema, InstallationLinkRequestSchema } from "../../src/domain/dtos/sync/sync.dto";
import { PensionPassAccessSchema, PensionPassAccessParamsSchema, ExitMobileTicketSchema } from "../../src/domain/dtos/mobile/mobile-operation.dto";
import type { Request, Response } from "express";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PensionController } from "../../src/presentation/routes/pension/pension.controller";
import { PensionPassController } from "../../src/presentation/routes/pension/pension-pass.controller";
import { InstallationsController } from "../../src/presentation/routes/installations/installations.controller";
import { LocalProjectsController } from "../../src/presentation/routes/local-projects/local-projects.controller";
import { MobileOperationController } from "../../src/presentation/routes/mobile/mobile-operation.controller";
import { SyncController } from "../../src/presentation/routes/sync/sync.controller";
import { logger } from "../../src/config/plugins/logger.plugin";

vi.mock("../../src/presentation/dependencies/repositories.dependencies", () => ({
  buildAuthRepository: () => ({}),
  buildPermissionProfileRepository: () => ({}),
  buildInstallationsRepository: () => ({}),
  buildSyncRepository: () => ({}),
}));

const stub = <T>(value: object = {}): T => value as unknown as T;
const request = (overrides: Record<string, unknown> = {}): Request => stub({
  body: {}, params: {}, query: {}, header: () => undefined, ...overrides,
});
const response = () => {
  const json = vi.fn((value: unknown) => value);
  const status = vi.fn().mockReturnValue({ json });
  const res: Response = stub({ status, locals: {}, req: { method: "POST", originalUrl: "/api/test" } });
  return { res, status, json, body: () => JSON.parse(JSON.stringify(json.mock.calls[0][0])) };
};
const run = async (req: Request, res: Response, handler: (req: Request, res: Response) => Promise<unknown>, ...middlewares: import("express").RequestHandler[]) => {
  for (const middleware of middlewares) {
    const next = vi.fn();
    await middleware(req, res, next);
    if (!next.mock.calls.length) return;
  }
  await handler(req, res);
};
const assertError = (reply: ReturnType<typeof response>, status: number, message: string, code: string, details: object | null = null) => {
  expect(reply.status).toHaveBeenCalledTimes(1);
  expect(reply.status).toHaveBeenCalledWith(status);
  expect(reply.body()).toEqual({ ok: false, message, error: message, code, statusCode: status, details });
};
const assertSuccess = (reply: ReturnType<typeof response>, status: number, body: object) => {
  expect(reply.status).toHaveBeenCalledWith(status);
  expect(reply.body()).toEqual(body);
};

beforeEach(() => { vi.spyOn(logger, "error").mockImplementation(() => {}); });
afterEach(() => { vi.restoreAllMocks(); });

describe("Errores HTTP de pensiones e instalaciones", () => {
  it("devuelve VALIDATION_ERROR con el mensaje del DTO de pensión", async () => {
    const createPension = vi.fn();
    const controller = new PensionController(stub({ createPension }));
    const reply = response();
    await run(request(), reply.res, controller.createPension, validate({ body: CreatePensionSchema }));
    assertError(reply, 400, "'proyecto' es requerido", "VALIDATION_ERROR", { fields: [{ field: "proyecto", message: "'proyecto' es requerido" }] });
    expect(createPension).not.toHaveBeenCalled();
  });

  it("conserva el 403 de acceso a otra pensión y traduce su mensaje", async () => {
    const createPension = vi.fn();
    const controller = new PensionController(stub({ createPension }));
    const reply = response();
    await run(request({ body: {
      proyecto: "proyecto-ajeno", nombre: "Mensual", validez: [{ weekDay: 1, from: [0], to: [23] }], precio: 500,
    } }), reply.res, controller.createPension, validate({ body: CreatePensionSchema }));
    assertError(reply, 403, "Acceso denegado", "FORBIDDEN");
    expect(createPension).not.toHaveBeenCalled();
  });

  it("conserva el 401 de los pases propios cuando no hay usuario", async () => {
    const controller = new PensionPassController(stub(), stub(), stub(), stub());
    const reply = response();
    await controller.getMyPensionPasses(request(), reply.res);
    assertError(reply, 401, "No autorizado", "UNAUTHORIZED");
  });

  it("conserva el mensaje de validación del DTO de pase", async () => {
    const controller = new PensionPassController(stub(), stub(), stub(), stub());
    const reply = response();
    await run(request(), reply.res, controller.createPensionPass, validate({ body: CreatePensionPassSchema }));
    assertError(reply, 400, "'name' es requerido", "VALIDATION_ERROR", { fields: [{ field: "name", message: "'name' es requerido" }] });
  });

  it("conserva el 400 de precontratación sin pensionId", async () => {
    const precontractPensionPass = vi.fn();
    const controller = new PensionPassController(stub({ precontractPensionPass }), stub(), stub(), stub());
    const reply = response();
    await run(request({ uid: "usuario", header: () => "clave-de-idempotencia-01" }), reply.res, controller.precontractPensionPass, requireIdempotencyKey());
    assertError(reply, 400, "'pensionId' es requerido", "BAD_REQUEST");
    expect(precontractPensionPass).not.toHaveBeenCalled();
  });

  it("conserva el 400 cuando falta la nota de rechazo", async () => {
    const rejectRequest = vi.fn();
    const controller = new InstallationsController(stub({ rejectRequest }), stub());
    const reply = response();
    await controller.rejectRequest(request({ params: { id: "solicitud" } }), reply.res);
    assertError(reply, 400, "La nota es obligatoria para rechazar", "BAD_REQUEST");
    expect(rejectRequest).not.toHaveBeenCalled();
  });

  it("conserva el 404 cuando el proyecto de una aprobación no existe", async () => {
    const approveRequest = vi.fn().mockResolvedValue({ missingProject: true });
    const controller = new InstallationsController(stub({ approveRequest }), stub());
    const reply = response();
    await controller.approveRequest(request({ params: { id: "solicitud" } }), reply.res);
    assertError(reply, 404, "Proyecto no encontrado", "NOT_FOUND");
  });
});

describe("Errores HTTP de sincronización", () => {
  it("conserva SYNC_PROJECT_MISMATCH", async () => {
    const getConfiguration = vi.fn();
    const controller = new SyncController(stub({ getConfiguration }), stub(), stub());
    const reply = response();
    await controller.getConfiguration(request({ params: { proyectoId: "otro" }, proyectoId: "propio" }), reply.res);
    assertError(reply, 403, "El proyecto no pertenece a esta instalacion", "SYNC_PROJECT_MISMATCH");
    expect(getConfiguration).not.toHaveBeenCalled();
  });

  it("conserva el 401 de un token de instalación inválido", async () => {
    const controller = new SyncController(stub(), stub(), stub({ rotateSyncToken: vi.fn().mockResolvedValue(null) }));
    const reply = response();
    await controller.rotateSyncToken(request({ installationId: "local", syncTokenHash: "hash" }), reply.res);
    assertError(reply, 401, "Token de instalación inválido", "UNAUTHORIZED");
  });

  it("conserva request dentro de details al vincular una instalación ya aprobada", async () => {
    const existing = { id: "solicitud", proyectoId: "otro", status: "approved" };
    const requestInstallationLink = vi.fn().mockResolvedValue({ status: "already-approved-other-project", request: existing });
    const controller = new SyncController(stub({ requestInstallationLink }), stub(), stub());
    const reply = response();
    await run(request({ installationId: "local", proyectoId: "propio" }), reply.res, controller.requestInstallationLink, validate({ body: InstallationLinkRequestSchema }));
    assertError(reply, 409, "Esta instalacion ya fue aprobada para otro proyecto", "CONFLICT", { request: existing });
  });

  it("conserva la validación del DTO de eventos", async () => {
    const receiveEvent = vi.fn();
    const controller = new SyncController(stub({ receiveEvent }), stub(), stub());
    const reply = response();
    await run(request(), reply.res, controller.receiveEvent, validate({ body: SyncEventSchema }));
    assertError(reply, 400, "eventId, proyectoId, eventType y aggregateId son requeridos", "VALIDATION_ERROR", { fields: [{ field: "", message: "eventId, proyectoId, eventType y aggregateId son requeridos" }] });
    expect(receiveEvent).not.toHaveBeenCalled();
  });
});

describe("Errores HTTP de proyectos locales", () => {
  const projectRequest = () => request({ params: { projectId: "proyecto", moduleId: "modulo" } });

  it("conserva localStatus y el 429 remoto", async () => {
    const controller = new LocalProjectsController(stub({ getSnapshot: vi.fn().mockResolvedValue({
      status: "local-error", localStatus: 429, error: "Demasiadas solicitudes",
    }) }));
    const reply = response();
    await controller.getSnapshot(projectRequest(), reply.res);
    assertError(reply, 429, "Demasiadas solicitudes", "TOO_MANY_REQUESTS", { localStatus: 429 });
  });

  it("conserva localStatus y el 413 remoto de vinculación", async () => {
    const controller = new LocalProjectsController(stub({ approveDeviceBinding: vi.fn().mockResolvedValue({
      status: "local-error", localStatus: 413, error: "Solicitud demasiado grande",
    }) }));
    const reply = response();
    await controller.approveDeviceBinding(projectRequest(), reply.res);
    assertError(reply, 413, "Solicitud demasiado grande", "PAYLOAD_TOO_LARGE", { localStatus: 413 });
  });

  it("normaliza un error remoto estructurado sin perderlo en details", async () => {
    const localError = { message: "No se encontró el recurso", field: "modulo" };
    const controller = new LocalProjectsController(stub({ getSnapshot: vi.fn().mockResolvedValue({
      status: "local-error", localStatus: 404, error: localError,
    }) }));
    const reply = response();
    await controller.getSnapshot(projectRequest(), reply.res);
    assertError(reply, 404, localError.message, "NOT_FOUND", { localStatus: 404, localError });
  });

  it("conserva el 500 remoto sin exponer su mensaje ni detalles internos", async () => {
    const controller = new LocalProjectsController(stub({ getSnapshot: vi.fn().mockResolvedValue({
      status: "local-error", localStatus: 500, error: "Información interna de OPERATIVO",
    }) }));
    const reply = response();
    await controller.getSnapshot(projectRequest(), reply.res);
    assertError(reply, 500, "Ocurrió un error inesperado", "INTERNAL_ERROR");
  });

  it("conserva el 409 de heartbeat sin URL y sus datos adicionales", async () => {
    const message = "El proyecto no tiene URL local configurada";
    const controller = new LocalProjectsController(stub({ getHeartbeat: vi.fn().mockResolvedValue({
      status: "missing-local-url", snapshot: null, error: message,
    }) }));
    const reply = response();
    await controller.getHeartbeat(projectRequest(), reply.res);
    assertError(reply, 409, message, "CONFLICT", { mode: "unavailable", snapshot: null, liveError: message });
  });

  it("conserva el 503 de heartbeat sin snapshot ni respuesta local", async () => {
    const message = "No se pudo consultar el estado en vivo";
    const controller = new LocalProjectsController(stub({ getHeartbeat: vi.fn().mockResolvedValue({
      status: "local-error", snapshot: null, error: undefined,
    }) }));
    const reply = response();
    await controller.getHeartbeat(projectRequest(), reply.res);
    assertError(reply, 503, message, "SERVICE_UNAVAILABLE", { mode: "unavailable", snapshot: null, liveError: message });
  });

  it("conserva el heartbeat 200 con snapshot y liveError sin envoltorio", async () => {
    const snapshot = { mode: "snapshot", snapshot: { generatedAt: 123 } };
    const controller = new LocalProjectsController(stub({ getHeartbeat: vi.fn().mockResolvedValue({
      status: "local-error", snapshot, error: "Sin conexión",
    }) }));
    const reply = response();
    await controller.getHeartbeat(projectRequest(), reply.res);
    assertSuccess(reply, 200, { ...snapshot, liveError: "Sin conexión" });
  });
});

describe("Errores HTTP de operaciones móviles", () => {
  const mobileRequest = () => request({
    uid: "usuario", params: { id: "pase", operationId: "operacion" },
    header: (name: string) => name === "Idempotency-Key" ? "operacion-prueba-1234" : undefined,
    body: { projectId: "proyecto", moduleToken: "modulo" },
  });

  it("conserva el 409 PENSION_ACCESS_REJECTED y la operación", async () => {
    const operation = { operationId: "operacion", status: "failed", error: "El pase ya se encuentra dentro" };
    const controller = new MobileOperationController(stub({ accessWithPensionPass: vi.fn().mockResolvedValue(operation) }));
    const reply = response();
    await run(mobileRequest(), reply.res, controller.accessWithPensionPass, requireIdempotencyKey({ code: "VALIDATION_ERROR" }), validate({ params: PensionPassAccessParamsSchema, body: PensionPassAccessSchema }));
    assertError(reply, 409, operation.error, "PENSION_ACCESS_REJECTED", { operation });
  });

  it("conserva el 503 PARKING_OFFLINE y la operación", async () => {
    const operation = { operationId: "operacion", status: "pending" };
    const controller = new MobileOperationController(stub({ accessWithPensionPass: vi.fn().mockResolvedValue(operation) }));
    const reply = response();
    await run(mobileRequest(), reply.res, controller.accessWithPensionPass, requireIdempotencyKey({ code: "VALIDATION_ERROR" }), validate({ params: PensionPassAccessParamsSchema, body: PensionPassAccessSchema }));
    assertError(reply, 503, "El estacionamiento no respondio; no se abrio la pluma", "PARKING_OFFLINE", { operation });
  });

  it("conserva la respuesta exitosa de acceso con pase", async () => {
    const pensionMove = { tipo: "ENTRADA" };
    const operation = { operationId: "operacion", status: "completed", payload: { pensionPassId: "pase" }, result: { pensionMove } };
    const controller = new MobileOperationController(stub({ accessWithPensionPass: vi.fn().mockResolvedValue(operation) }));
    const reply = response();
    await run(mobileRequest(), reply.res, controller.accessWithPensionPass, requireIdempotencyKey({ code: "VALIDATION_ERROR" }), validate({ params: PensionPassAccessParamsSchema, body: PensionPassAccessSchema }));
    assertSuccess(reply, 200, { operation, pensionMove, pensionPass: { id: "pase", inParking: true } });
  });

  it("conserva el 503 de salida rechazada y operation y ticket en details", async () => {
    const ticket = { uid: "ticket" };
    const operation = { operationId: "operacion", status: "failed", error: "Ticket sin pagar", result: { ticket } };
    const controller = new MobileOperationController(stub({ exitTicket: vi.fn().mockResolvedValue(operation) }));
    const reply = response();
    await run(mobileRequest(), reply.res, controller.exitTicket, requireIdempotencyKey({ code: "VALIDATION_ERROR" }), validate({ body: ExitMobileTicketSchema }));
    assertError(reply, 503, operation.error, "SERVICE_UNAVAILABLE", { operation, ticket });
  });

  it("proporciona un mensaje cuando la salida sigue pendiente", async () => {
    const operation = { operationId: "operacion", status: "pending" };
    const controller = new MobileOperationController(stub({ exitTicket: vi.fn().mockResolvedValue(operation) }));
    const reply = response();
    await run(mobileRequest(), reply.res, controller.exitTicket, requireIdempotencyKey({ code: "VALIDATION_ERROR" }), validate({ body: ExitMobileTicketSchema }));
    assertError(reply, 503, "No se pudo completar la salida del ticket", "SERVICE_UNAVAILABLE", { operation });
  });

  it("conserva la salida de ticket completada sin envoltorio de error", async () => {
    const ticket = { uid: "ticket" };
    const operation = { operationId: "operacion", status: "completed", result: { ticket } };
    const controller = new MobileOperationController(stub({ exitTicket: vi.fn().mockResolvedValue(operation) }));
    const reply = response();
    await run(mobileRequest(), reply.res, controller.exitTicket, requireIdempotencyKey({ code: "VALIDATION_ERROR" }), validate({ body: ExitMobileTicketSchema }));
    assertSuccess(reply, 200, { operation, ticket });
  });

  it("conserva el error como dato de una consulta exitosa de operación", async () => {
    const operation = { operationId: "operacion", status: "completed", error: "" };
    const controller = new MobileOperationController(stub({ getOperation: vi.fn().mockResolvedValue(operation) }));
    const reply = response();
    await controller.getOperation(mobileRequest(), reply.res);
    assertSuccess(reply, 200, { operation });
  });
});
