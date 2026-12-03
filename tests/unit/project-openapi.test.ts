import { describe, expect, it } from "vitest";
import { CreateProjectInputSchema, CreateProjectMultipartSchema, CreateProjectSchema } from "../../src/domain/dtos/parking/create-project.dto";
import { UpdateProjectInputSchema, UpdateProjectMultipartSchema, UpdateProjectSchema } from "../../src/domain/dtos/parking/update-project.dto";
import { ProjectListQueryInputSchema, ProjectListQuerySchema } from "../../src/domain/dtos/parking/project-list-query.dto";
import { parseBooleanField, parseCoordinatesField, parseJsonField } from "../../src/presentation/helpers/multipart-fields";
import { buildOpenApiDocument } from "../../src/presentation/openapi/document";
import { ProjectLinkTokenResponseSchema, ProjectListResponseSchema, ProjectRateResponseSchema, projectDocs } from "../../src/presentation/routes/parking/proyecto.openapi";

const project = {
  id: "p", nombre: "Estacionamiento", coordinates: [0, 0], ciudad: "Morelia", identificador: "P",
  remoteSupport: null, zonaHoraria: "America/Mexico_City", capacidad: null, estado: true,
};

describe("OpenAPI de proyectos", () => {
  it("publica nueve operaciones y restringe la eliminación a SUPER", () => {
    const document = buildOpenApiDocument([projectDocs]);
    const paths = document.paths ?? {};
    expect(Object.keys(paths)).toHaveLength(5);
    expect(Object.values(paths).flatMap((path) => Object.keys(path ?? {}).filter(
      (method) => ["get", "post", "patch", "delete"].includes(method),
    ))).toHaveLength(9);
    expect(paths["/api/proyectos/{id}"]?.delete).toMatchObject({
      "x-access": { auth: "session", apps: ["ADMIN_WEB"], roles: ["SUPER_ROLE"], modules: [["projects"]] },
    });
    expect(paths["/api/proyectos"]?.get).toMatchObject({
      "x-access": { auth: "session", apps: ["ADMIN_WEB"], roles: "any", modules: [["projects"]] },
    });
    expect(paths["/api/proyectos"]?.post?.responses?.[201]).toBeDefined();
    expect(paths["/api/proyectos/{id}/installation-link-token"]?.post?.responses?.[200]).toBeDefined();
  });

  it("publica la creación JSON con los campos requeridos del DTO", () => {
    const body = { nombre: "Proyecto", descripcion: "Prueba", capacidad: 80, coordinates: [0, 0] };
    expect(CreateProjectInputSchema.safeParse(body).success).toBe(true);
    expect(CreateProjectSchema.safeParse(body).success).toBe(true);
    expect(CreateProjectInputSchema.safeParse({ ...body, externalParkingId: "externo" }).success).toBe(false);
    expect(CreateProjectSchema.safeParse({ ...body, externalParkingId: "externo" }).success).toBe(false);
  });

  it("documenta multipart con las normalizaciones existentes", () => {
    const body = { nombre: "Proyecto", descripcion: "Prueba", coordinates: "[0,0]", estado: "1", capacidad: "80",
      remoteSupport: '{"provider":"CUSTOM","enabled":true}', image: "imagen.png" };
    expect(CreateProjectMultipartSchema.safeParse(body).success).toBe(true);
    const parsed = CreateProjectSchema.parse({
      ...body, coordinates: parseCoordinatesField(body.coordinates), estado: parseBooleanField(body.estado),
      remoteSupport: parseJsonField(body.remoteSupport),
    });
    expect(parsed).toMatchObject({ coordinates: [0, 0], estado: true, capacidad: 80 });
  });

  it("conserva la capacidad vacía y el borrado de imagen en actualización", () => {
    expect(UpdateProjectInputSchema.safeParse({ capacidad: null, clearImage: true }).success).toBe(true);
    expect(UpdateProjectMultipartSchema.safeParse({ capacidad: "", clearImage: "true" }).success).toBe(true);
    expect(UpdateProjectSchema.parse({ capacidad: "", img: "" })).toMatchObject({ capacidad: null, img: "" });
  });

  it("documenta filtros y paginación sin eliminar valores de query", () => {
    const input = { estado: "0", ciudad: "Morelia", search: "p", page: 1, limit: 20 };
    expect(ProjectListQueryInputSchema.safeParse(input).success).toBe(true);
    expect(ProjectListQuerySchema.parse(input)).toMatchObject({ ...input, estado: false });
    expect(ProjectListQueryInputSchema.safeParse({ estado: "quizas" }).success).toBe(false);
  });

  it("distingue las respuestas paginadas y sin paginar", () => {
    const pagination = { total: 1, page: 1, limit: 20, totalPages: 1 };
    expect(ProjectListResponseSchema.safeParse({ proyectos: [project] }).success).toBe(true);
    expect(ProjectListResponseSchema.safeParse({ proyectos: [project], items: [project], ...pagination, pagination }).success).toBe(true);
    expect(ProjectListResponseSchema.safeParse({ proyectos: [project], total: 1 }).success).toBe(false);
  });

  it("documenta el token visible sin añadir sus datos internos", () => {
    const body = { proyecto: project, installationLinkToken: "token-de-prueba" };
    expect(ProjectLinkTokenResponseSchema.safeParse(body).success).toBe(true);
    expect(ProjectLinkTokenResponseSchema.safeParse({ ...body, installationLinkTokenHash: "hash" }).success).toBe(false);
  });

  it("documenta las tarifas ausentes y las versiones registradas", () => {
    const rate = { version: 1, toleranceMinutes: 5, firstBlockMinutes: 60, firstBlockPrice: 20,
      fractionMinutes: 15, fractionPrice: 5, dailyMax: null, createdBy: "u", savedAt: 100, installationId: "i" };
    expect(ProjectRateResponseSchema.safeParse({ tarifa: null, historial: [] }).success).toBe(true);
    expect(ProjectRateResponseSchema.safeParse({ tarifa: rate, historial: [rate] }).success).toBe(true);
    expect(ProjectRateResponseSchema.safeParse({ tarifa: { ...rate, savedAt: "100" }, historial: [] }).success).toBe(false);
  });
});
