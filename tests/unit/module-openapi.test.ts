import { describe, expect, it } from "vitest";
import { CreateModuleInputSchema, CreateModuleSchema } from "../../src/domain/dtos/parking/create-module.dto";
import { UpdateModuleInputSchema, UpdateModuleSchema } from "../../src/domain/dtos/parking/update-module.dto";
import { ModuleSubmoduleInputSchema, ModuleSubmoduleSchema } from "../../src/domain/dtos/parking/module-submodule.dto";
import { ModuleListQueryInputSchema, ModuleListQuerySchema } from "../../src/domain/dtos/parking/module-list-query.dto";
import { ModuleEntity } from "../../src/domain/entities/parking/module.entity";
import { MODULE_TYPES } from "../../src/domain/entities/parking/module-type.entity";
import { MODULE_TYPE_CAPABILITIES } from "../../src/domain/entities/parking/module-type-capabilities.entity";
import { buildOpenApiDocument } from "../../src/presentation/openapi/document";
import {
  moduleDocs, ModuleResponseSchema, ModuleCapabilitiesResponseSchema,
  ModuleListResponseSchema, SubmoduleResponseSchema,
} from "../../src/presentation/routes/parking/module.openapi";

const moduleFixture = () => {
  const entity = ModuleEntity.fromObject({ id: "module", nombre: "Entrada", proyecto: "project", tipo: "ENTRADA", identificador: "entry" });
  return { ...JSON.parse(JSON.stringify(entity)) as Record<string, unknown>, capabilities: entity.capabilities };
};

describe("Contrato OpenAPI de módulos", () => {
  it("publica las doce operaciones y sus permisos", () => {
    const paths = buildOpenApiDocument([moduleDocs]).paths ?? {};
    expect(Object.values(paths).reduce((sum, item) => sum + Object.keys(item ?? {}).length, 0)).toBe(12);
    expect(paths["/api/modulos"]?.get).toMatchObject({ "x-access": { apps: ["ADMIN_WEB"], roles: "any", modules: [["modules"]] } });
    expect(paths["/api/modulos"]?.post).toMatchObject({ "x-access": { roles: ["ADMIN_ROLE", "SUPER_ROLE"] } });
    expect(paths["/api/modulos/{id}"]?.delete).toMatchObject({ "x-access": { roles: ["SUPER_ROLE"] } });
    expect(paths["/api/modulos/{id}/submodulos/{submoduloId}"]?.delete).toMatchObject({ "x-access": { roles: ["SUPER_ROLE"] } });
  });
  it("reutiliza la validación de creación", () => {
    const body = { nombre: "Entrada", proyecto: "project", tipo: " entrada ", identificador: "entry", coordinates: ["1", 2] };
    expect(CreateModuleSchema.parse(CreateModuleInputSchema.parse(body))).toEqual(CreateModuleSchema.parse(body));
    expect(CreateModuleInputSchema.safeParse({ ...body, tipo: "NAVE" }).success).toBe(false);
  });
  it("reutiliza la actualización y permite limpiar soporte remoto", () => {
    const body = { nombre: "", remoteSupport: null, estado: false };
    expect(UpdateModuleSchema.parse(UpdateModuleInputSchema.parse(body))).toEqual(UpdateModuleSchema.parse(body));
  });
  it("reutiliza la entrada de submódulos", () => {
    const body = { nombre: "Lector", tipo: "qr_scanner", estado: false };
    expect(ModuleSubmoduleSchema.parse(ModuleSubmoduleInputSchema.parse(body))).toEqual(ModuleSubmoduleSchema.parse(body));
    expect(ModuleSubmoduleInputSchema.safeParse({ tipo: "QR_SCANNER" }).success).toBe(false);
  });
  it("conserva tipos, el alias y el estado del listado", () => {
    const query = { tipos: "ENTRADA,SALIDA", tipo: "NAVE", estado: " FALSE ", page: 1, limit: 20 };
    expect(ModuleListQuerySchema.parse(ModuleListQueryInputSchema.parse(query))).toEqual(ModuleListQuerySchema.parse(query));
    expect(ModuleListQuerySchema.parse(ModuleListQueryInputSchema.parse({ tipo: "SALIDA" })).tipos).toEqual(["SALIDA"]);
    expect(ModuleListQuerySchema.parse(ModuleListQueryInputSchema.parse({ tipos: ["ENTRADA", "SALIDA"] })).tipos).toEqual(["ENTRADA", "SALIDA"]);
    expect(ModuleListQueryInputSchema.safeParse({ estado: "quizas" }).success).toBe(false);
    expect(ModuleListQueryInputSchema.safeParse({ tipo: "NAVE" }).success).toBe(false);
  });
  it("utiliza las capacidades compartidas sin aceptar campos adicionales", () => {
    for (const type of MODULE_TYPES) {
      const capabilities = MODULE_TYPE_CAPABILITIES[type];
      expect(ModuleCapabilitiesResponseSchema.safeParse(capabilities).success).toBe(true);
      expect(ModuleCapabilitiesResponseSchema.safeParse({ ...capabilities, extra: true }).success).toBe(false);
    }
  });
  it("publica módulos y submódulos sin propiedades internas", () => {
    const module = moduleFixture();
    expect(ModuleResponseSchema.safeParse(module).success).toBe(true);
    expect(ModuleResponseSchema.safeParse({ ...module, internal: true }).success).toBe(false);
    const submodule = { submoduloId: "sub", nombre: "Lector", tipo: "QR_SCANNER", estado: true };
    expect(SubmoduleResponseSchema.safeParse(submodule).success).toBe(true);
    expect(SubmoduleResponseSchema.safeParse({ ...submodule, moduloId: "module" }).success).toBe(false);
  });
  it("distingue la lista de la página con sus dos colecciones", () => {
    const module = moduleFixture();
    const pagination = { page: 1, limit: 20, total: 1, totalPages: 1 };
    expect(ModuleListResponseSchema.safeParse({ modulos: [module] }).success).toBe(true);
    expect(ModuleListResponseSchema.safeParse({ modulos: [module], items: [module], ...pagination, pagination }).success).toBe(true);
    expect(ModuleListResponseSchema.safeParse({ modulos: [module], ...pagination }).success).toBe(false);
  });
});
