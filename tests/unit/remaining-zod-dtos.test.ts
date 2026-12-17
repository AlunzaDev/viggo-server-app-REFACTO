import { describe, expect, it } from "vitest";
import { parseWith } from "../../src/domain/dtos/shared/zod";
import { CreatePensionSchema } from "../../src/domain/dtos/pension/create-pension.dto";
import { UpdatePensionSchema } from "../../src/domain/dtos/pension/update-pension.dto";
import { CreatePensionPassSchema } from "../../src/domain/dtos/pension/create-pension-pass.dto";
import { UpdatePensionPassSchema } from "../../src/domain/dtos/pension/update-pension-pass.dto";
import { CreateMobileTicketSchema, ExitMobileTicketSchema, PensionPassAccessSchema, MobileHistoryQuerySchema } from "../../src/domain/dtos/mobile/mobile-operation.dto";
import { SyncEventSchema, HeartbeatSnapshotSchema, InstallationLinkRequestSchema, AccessUserEmailParamsSchema, AccessUserLookupSchema } from "../../src/domain/dtos/sync/sync.dto";
import { DashboardQuerySchema } from "../../src/domain/dtos/dashboard/dashboard-query.dto";

describe("DTOs restantes", () => {
  it("conserva el orden de pensión", () => {
    expect(parseWith(CreatePensionSchema, {})[0]).toBe("'proyecto' es requerido");
    expect(parseWith(CreatePensionSchema, { proyecto: "p" })[0]).toBe("'nombre' es requerido");
    expect(parseWith(CreatePensionSchema, { proyecto: "p", nombre: "n" })[0]).toBe("'validez' es requerido");
  });
  it("convierte los horarios y el precio", () => {
    expect(CreatePensionSchema.parse({ proyecto: " p ", nombre: " n ", validez: [{ weekDay: "1", from: ["2"], to: ["3"] }], precio: "20" })).toMatchObject({ proyecto: "p", nombre: "n", validez: [{ weekDay: 1, from: [2], to: [3] }], precio: 20, estado: true });
  });
  it("permite una actualización parcial", () => {
    expect(UpdatePensionSchema.parse({ precio: "12", nombre: " " })).toMatchObject({ precio: 12, nombre: "" });
  });
  it("conserva el orden del pase", () => {
    expect(parseWith(CreatePensionPassSchema, {})[0]).toBe("'name' es requerido");
    expect(parseWith(CreatePensionPassSchema, { name: "pase" })[0]).toBe("'pension' es requerido");
    expect(parseWith(CreatePensionPassSchema, { name: "pase", pension: "p" })[0]).toBe("'idPass' es requerido");
  });
  it("conserva valores por defecto del pase", () => {
    expect(CreatePensionPassSchema.parse({ name: "n", pension: "p", idPass: "i", created: "42" })).toMatchObject({ created: 42, from: -1, to: -1, vigent: false, antiPassback: true, inParking: false, estado: true });
  });
  it("conserva conversiones parciales del pase", () => {
    expect(UpdatePensionPassSchema.parse({ name: " n ", created: "10", vigent: false })).toMatchObject({ name: "n", created: 10, vigent: false });
  });
  it("valida entrada en orden", () => {
    expect(parseWith(CreateMobileTicketSchema, {})[0]).toBe("moduleToken es requerido");
    expect(parseWith(CreateMobileTicketSchema, { moduleToken: "m" })[0]).toBe("projectId es requerido");
  });
  it("conserva el mensaje de acceso con pase", () => {
    expect(parseWith(PensionPassAccessSchema, {})[0]).toBe("projectId y moduleToken son requeridos");
  });
  it("conserva el mensaje compuesto de salida", () => {
    expect(parseWith(ExitMobileTicketSchema, {})[0]).toBe("Idempotency-Key, projectId y moduleToken son requeridos");
  });
  it("conserva límites y fechas del historial móvil", () => {
    expect(MobileHistoryQuerySchema.parse({ page: "2", limit: "300", from: "0" })).toMatchObject({ page: 2, limit: 100, from: 0 });
  });
  it("conserva precedencia de eventos de OPERATIVO", () => {
    expect(parseWith(SyncEventSchema, {})[0]).toBe("eventId, proyectoId, eventType y aggregateId son requeridos");
    const event = { eventId: "e", proyectoId: "p", eventType: "t", aggregateId: "a" };
    expect(parseWith(SyncEventSchema, event)[0]).toBe("occurredAt debe ser numerico");
    expect(parseWith(SyncEventSchema, { ...event, occurredAt: 1 })[0]).toBe("payload debe ser un objeto");
  });
  it("conserva payload y posición de eventos", () => {
    expect(SyncEventSchema.parse({ eventId: 1, proyectoId: "p", eventType: "t", aggregateId: "a", occurredAt: "12", sourcePosition: 3, payload: { extra: true } })).toMatchObject({ eventId: "1", occurredAt: 12, sourcePosition: "3", payload: { extra: true } });
  });
  it("conserva precedencia de snapshot", () => {
    expect(parseWith(HeartbeatSnapshotSchema, {})[0]).toBe("proyectoId es requerido");
    expect(parseWith(HeartbeatSnapshotSchema, { proyectoId: "p" })[0]).toBe("generatedAt debe ser numerico");
    expect(parseWith(HeartbeatSnapshotSchema, { proyectoId: "p", generatedAt: 1 })[0]).toBe("summary es requerido");
  });
  it("filtra módulos del snapshot sin modificar objetos válidos", () => {
    expect(HeartbeatSnapshotSchema.parse({ proyectoId: "p", generatedAt: 1, summary: {}, modules: [null, { id: "m" }, 1] })).toMatchObject({ source: "operativo-sync", modules: [{ id: "m" }] });
  });
  it("convierte coordenadas de vinculación", () => {
    expect(InstallationLinkRequestSchema.parse({ browserCoordinates: ["1", "2"] })).toMatchObject({ browserCoordinates: [1, 2] });
  });
  it("normaliza correo de búsqueda y valida aplicación", () => {
    expect(AccessUserEmailParamsSchema.parse({ correo: " A@B.MX " })).toEqual({ correo: "a@b.mx" });
    expect(parseWith(AccessUserLookupSchema, {})[0]).toBe("app es requerida y debe ser una aplicación válida");
  });
  it("conserva precedencia del período del dashboard", () => {
    expect(parseWith(DashboardQuerySchema, { projectIds: "mal" })[0]).toBe("Selecciona un período válido de hasta 366 días");
  });
  it("convierte proyectos del dashboard en una lista sin duplicados", () => {
    const a = "00000000-0000-4000-8000-000000000001";
    const b = "00000000-0000-4000-8000-000000000002";
    expect(DashboardQuerySchema.parse({ from: "0", to: "1", projectIds: `${a},${b}` })).toEqual({ from: 0, to: 1, projectIds: [a, b] });
    expect(DashboardQuerySchema.parse({ from: "0", to: "1", projectIds: `${a}, ${b},${a}` })).toEqual({ from: 0, to: 1, projectIds: [a, b] });
  });
  it("interpreta proyectos vacíos o all como todos los permitidos", () => {
    expect(DashboardQuerySchema.parse({ from: "0", to: "1" })).toEqual({ from: 0, to: 1, projectIds: null });
    expect(DashboardQuerySchema.parse({ from: "0", to: "1", projectIds: " , " })).toEqual({ from: 0, to: 1, projectIds: null });
    expect(DashboardQuerySchema.parse({ from: "0", to: "1", projectIds: "all" })).toEqual({ from: 0, to: 1, projectIds: null });
  });
  it("rechaza un proyecto inválido en la lista", () => {
    const a = "00000000-0000-4000-8000-000000000001";
    expect(parseWith(DashboardQuerySchema, { from: 0, to: 1, projectIds: `${a},nope` })[0]).toBe("Proyecto inválido");
  });
  it("limita la lista del dashboard a 50 proyectos", () => {
    const projectIds = Array.from({ length: 51 }, (_, index) => `00000000-0000-4000-8000-${String(index + 1).padStart(12, "0")}`).join(",");
    expect(parseWith(DashboardQuerySchema, { from: 0, to: 1, projectIds })[0]).toBe("Máximo 50 proyectos");
  });
});
