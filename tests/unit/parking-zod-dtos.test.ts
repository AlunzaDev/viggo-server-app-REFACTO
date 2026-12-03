import { describe, expect, it } from "vitest";
import { parseWith } from "../../src/domain/dtos/shared/zod";
import { CreateProjectSchema } from "../../src/domain/dtos/parking/create-project.dto";
import { UpdateProjectSchema } from "../../src/domain/dtos/parking/update-project.dto";
import { CreateModuleSchema } from "../../src/domain/dtos/parking/create-module.dto";
import { UpdateModuleSchema } from "../../src/domain/dtos/parking/update-module.dto";
import { ModuleSubmoduleSchema } from "../../src/domain/dtos/parking/module-submodule.dto";
import { ModuleListQuerySchema } from "../../src/domain/dtos/parking/module-list-query.dto";
import { ProjectListQuerySchema } from "../../src/domain/dtos/parking/project-list-query.dto";
import { CreatePaymentProviderSchema, UpdatePaymentProviderSchema } from "../../src/domain/dtos/parking/payment-provider.dto";
import { MODULE_TYPES } from "../../src/domain/entities/parking/module-type.entity";
import { MODULE_SUBMODULE_TYPES } from "../../src/domain/entities/parking/module.entity";

const project = { nombre: "Centro", descripcion: "Principal" };
const moduleBody = { nombre: "Entrada", proyecto: "p1", tipo: "ENTRADA", identificador: "ENT-1" };
const zoneError = "'zonaHoraria' debe ser una zona horaria valida (por ejemplo America/Tijuana)";
const capacityError = "'capacidad' debe ser un número entero de lugares entre 1 y 100000";

describe("Project schemas", () => {
  it("preserves the order of dependent and required fields", () => {
    expect(parseWith(CreateProjectSchema, { externalParkingId: "id", capacidad: 0 })[0]).toBe("'paymentProviderId' es requerido cuando se captura 'externalParkingId'");
    expect(parseWith(CreateProjectSchema, { capacidad: 0 })[0]).toBe("'nombre' es requerido");
    expect(parseWith(CreateProjectSchema, { nombre: "Centro", zonaHoraria: "inválida", capacidad: 0 })[0]).toBe("'descripcion' es requerido");
    expect(parseWith(CreateProjectSchema, { ...project, zonaHoraria: "inválida", capacidad: 0 })[0]).toBe(zoneError);
    expect(parseWith(CreateProjectSchema, { ...project, capacidad: 0 })[0]).toBe(capacityError);
  });

  it("retains creation defaults and discards extra fields", () => {
    const dto = CreateProjectSchema.parse({ ...project, codigoProyecto: "externo", estado: "false" });
    expect(dto).toMatchObject({ nombre: "Centro", descripcion: "Principal", coordinates: [0, 0], ciudad: "Sin especificar", estado: true, capacidad: null, zonaHoraria: "America/Mexico_City" });
    expect(dto.identificador).toMatch(/^VIGGO-[0-9A-F-]{36}$/);
    expect(dto).not.toHaveProperty("codigoProyecto");
  });

  it("normalizes text, capacity, and a polygon", () => {
    const dto = CreateProjectSchema.parse({ ...project, nombre: " Centro ", ciudad: " GDL ", identificador: " ID ", serverMac: " ab:cd ", paymentProvider: " viggo ", externalParkingId: " p ", paymentProviderId: " provider ", capacidad: "120", coordinates: [["1", "2"], ["bad", 4], [3, 4, 5]] });
    expect(dto).toMatchObject({ nombre: "Centro", ciudad: "GDL", identificador: "ID", serverMac: "AB:CD", paymentProvider: "VIGGO", externalParkingId: "p", paymentProviderId: "provider", capacidad: 120, coordinates: [[1, 2], [3, 4]] });
  });

  it("omits disabled remote support on creation but retains it on update", () => {
    const remoteSupport = { provider: "RUSTDESK", enabled: false };
    expect(CreateProjectSchema.parse({ ...project, remoteSupport }).remoteSupport).toBeUndefined();
    expect(UpdateProjectSchema.parse({ remoteSupport }).remoteSupport).toMatchObject({ provider: "RUSTDESK", enabled: false });
  });

  it("retains optional and clearable update fields", () => {
    const dto = UpdateProjectSchema.parse({ direccion: " ", paymentProviderId: " ", coordinates: [], capacidad: "", img: "", estado: false, extra: true });
    expect(dto).toMatchObject({ direccion: "", paymentProviderId: undefined, coordinates: undefined, capacidad: null, img: "", estado: false });
    expect(dto).not.toHaveProperty("extra");
    expect(UpdateProjectSchema.parse({}).capacidad).toBeUndefined();
  });

  it("validates update time zone before capacity", () => {
    expect(parseWith(UpdateProjectSchema, { zonaHoraria: "inválida", capacidad: 0 })[0]).toBe(zoneError);
    expect(parseWith(UpdateProjectSchema, { capacidad: 0 })[0]).toBe(capacityError);
  });
});

describe("Module schemas", () => {
  it("preserves the required field order", () => {
    expect(parseWith(CreateModuleSchema, {})[0]).toBe("'nombre' es requerido");
    expect(parseWith(CreateModuleSchema, { nombre: "x" })[0]).toBe("'proyecto' es requerido");
    expect(parseWith(CreateModuleSchema, { nombre: "x", proyecto: "p" })[0]).toBe("'tipo' es requerido");
    expect(parseWith(CreateModuleSchema, { nombre: "x", proyecto: "p", tipo: "NAVE" })[0]).toBe(`'tipo' debe ser uno de: ${MODULE_TYPES.join(", ")}`);
    expect(parseWith(CreateModuleSchema, { nombre: "x", proyecto: "p", tipo: "ENTRADA" })[0]).toBe("'identificador' es requerido");
  });

  it("normalizes only the original fields and discards supplied submodules", () => {
    const dto = CreateModuleSchema.parse({ ...moduleBody, nombre: " Entrada ", tipo: " entrada ", proyecto: " p1 ", estado: "false", coordinates: ["1", "2"], ip: " ", submodulos: [{ nombre: "otro" }], extra: true });
    expect(dto).toMatchObject({ nombre: "Entrada", proyecto: "p1", tipo: "ENTRADA", estado: true, coordinates: [1, 2], ip: undefined, submodulos: [] });
    expect(dto).not.toHaveProperty("extra");
  });

  it("keeps invalid coordinates and remote support normalization", () => {
    expect(CreateModuleSchema.parse({ ...moduleBody, coordinates: [1, "bad"], remoteSupport: { provider: "otro" } })).toMatchObject({ coordinates: undefined, remoteSupport: null });
    expect(CreateModuleSchema.parse({ ...moduleBody, remoteSupport: { provider: "rustdesk", deviceId: 3, enabled: "false", linkedAt: "2026-01-01" } }).remoteSupport).toMatchObject({ provider: "RUSTDESK", deviceId: "3", enabled: true, linkedAt: new Date("2026-01-01") });
  });

  it("retains empty text and undefined state in updates", () => {
    expect(UpdateModuleSchema.parse({ nombre: " ", estado: "false", coordinates: [1, 2, 3], remoteSupport: null })).toMatchObject({ nombre: "", estado: undefined, coordinates: undefined, remoteSupport: null });
    expect(UpdateModuleSchema.parse({ estado: false }).estado).toBe(false);
  });

  it("rejects an explicit invalid type on update", () => {
    expect(parseWith(UpdateModuleSchema, { tipo: null })[0]).toBe(`'tipo' debe ser uno de: ${MODULE_TYPES.join(", ")}`);
    expect(UpdateModuleSchema.parse({}).tipo).toBeUndefined();
  });

  it("uses the same validation for submodule creation and update", () => {
    expect(parseWith(ModuleSubmoduleSchema, { tipo: "NAVE" })[0]).toBe("'nombre' es requerido");
    expect(parseWith(ModuleSubmoduleSchema, { nombre: "Lector", tipo: " " })[0]).toBe("'tipo' es requerido");
    expect(parseWith(ModuleSubmoduleSchema, { nombre: "Lector", tipo: "NAVE" })[0]).toBe(`'tipo' debe ser uno de: ${MODULE_SUBMODULE_TYPES.join(", ")}`);
    expect(ModuleSubmoduleSchema.parse({ nombre: " Lector ", tipo: " qr_scanner ", identificador: " ", coordinates: ["1", "2"] })).toMatchObject({ nombre: "Lector", tipo: "QR_SCANNER", identificador: "", coordinates: [1, 2], estado: undefined });
  });
});

describe("Parking list queries", () => {
  it("preserves type aliases and CSV / repeated values", () => {
    expect(ModuleListQuerySchema.parse({ tipo: " salida ", proyecto: " p1 ", search: " norte " })).toMatchObject({ tipos: ["SALIDA"], proyecto: "p1", search: "norte" });
    expect(ModuleListQuerySchema.parse({ tipos: "ENTRADA,SALIDA", tipo: "NAVE" }).tipos).toEqual(["ENTRADA", "SALIDA"]);
    expect(ModuleListQuerySchema.parse({ tipos: ["ENTRADA", "SALIDA"] }).tipos).toEqual(["ENTRADA", "SALIDA"]);
  });

  it("validates module types before state", () => {
    expect(parseWith(ModuleListQuerySchema, { tipo: "NAVE", estado: "1" })[0]).toBe("'tipo' no es valido");
    expect(parseWith(ModuleListQuerySchema, { estado: "1" })[0]).toBe("'estado' debe ser boolean");
    expect(ModuleListQuerySchema.parse({ estado: " FALSE " }).estado).toBe(false);
  });

  it("preserves the broader project state coercions", () => {
    for (const value of ["true", "1", "yes", "on"]) expect(ProjectListQuerySchema.parse({ estado: value }).estado).toBe(true);
    for (const value of ["false", "0", "no", "off"]) expect(ProjectListQuerySchema.parse({ estado: value }).estado).toBe(false);
    expect(parseWith(ProjectListQuerySchema, { estado: 1 })[0]).toBe("'estado' debe ser boolean");
  });

  it("keeps pagination fields without validating them twice", () => {
    const query = { page: "2", limit: "5", from: "2026-01-01", to: "2026-01-02", extra: "discard" };
    for (const schema of [ModuleListQuerySchema, ProjectListQuerySchema]) {
      const parsed = schema.parse(query);
      expect(parsed).toMatchObject({ page: "2", limit: "5", from: "2026-01-01", to: "2026-01-02" });
      expect(parsed).not.toHaveProperty("extra");
    }
  });
});

describe("Payment provider schemas", () => {
  it("keeps creation defaults and strips extra fields", () => {
    const dto = CreatePaymentProviderSchema.parse({ nombre: " Proveedor ", extra: true });
    expect(dto).toMatchObject({ nombre: "Proveedor", integration: "viggo", adapter: "", baseUrl: "", active: true, timeoutMs: 8000, authHeader: "", apiMapping: null });
    expect(dto).not.toHaveProperty("extra");
  });

  it("keeps name validation before apiMapping", () => {
    expect(parseWith(CreatePaymentProviderSchema, { apiMapping: "{" })[0]).toBe("'nombre' es requerido");
    expect(parseWith(UpdatePaymentProviderSchema, { nombre: " ", apiMapping: "{" })[0]).toBe("'nombre' no puede estar vacío");
    expect(parseWith(CreatePaymentProviderSchema, { nombre: "x", apiMapping: "{" })[0]).toBe("'apiMapping' debe ser JSON valido");
    expect(parseWith(UpdatePaymentProviderSchema, { apiMapping: "{" })[0]).toBe("'apiMapping' debe ser JSON valido");
  });

  it("retains multipart conversions and defers config rules to the domain", () => {
    expect(CreatePaymentProviderSchema.parse({ nombre: " x ", active: "false", timeoutMs: "2500.9", apiMapping: '{"custom":true}', integration: "other" })).toMatchObject({ nombre: "x", active: false, timeoutMs: 2500, apiMapping: { custom: true }, integration: "other" });
    expect(CreatePaymentProviderSchema.parse({ nombre: "x", active: "1", timeoutMs: "bad" }).active).toBe(true);
    expect(CreatePaymentProviderSchema.parse({ nombre: "x", timeoutMs: "bad" }).timeoutMs).toBeNaN();
  });

  it("distinguishes omitted mapping, clearing and empty credential", () => {
    expect(UpdatePaymentProviderSchema.parse({ credential: " ", extra: 1 })).toEqual({});
    expect(UpdatePaymentProviderSchema.parse({ apiMapping: "", active: "false", logo: "" })).toEqual({ apiMapping: null, active: false, logo: "" });
    expect(UpdatePaymentProviderSchema.parse({ apiMapping: "null" })).toEqual({ apiMapping: null });
  });
});
