import { describe, expect, it } from "vitest";
import { parseWith } from "../../src/domain/dtos/shared/zod";
import { CreateProjectSchema } from "../../src/domain/dtos/parking/create-project.dto";
import { UpdateProjectSchema } from "../../src/domain/dtos/parking/update-project.dto";

describe("project time zone", () => {
  const base = { nombre: "Plaza", descripcion: "Estacionamiento" };

  it("defaults to Mexico City and accepts real IANA zones", () => {
    expect(parseWith(CreateProjectSchema, base)[1]?.zonaHoraria).toBe("America/Mexico_City");
    expect(parseWith(CreateProjectSchema, { ...base, zonaHoraria: "America/Tijuana" })[1]?.zonaHoraria).toBe("America/Tijuana");
    expect(parseWith(UpdateProjectSchema, { zonaHoraria: "America/Cancun" })[1]?.zonaHoraria).toBe("America/Cancun");
    // Not sending it leaves the stored one alone.
    expect(parseWith(UpdateProjectSchema, { nombre: "Otra" })[1]?.zonaHoraria).toBeUndefined();
  });

  it("rejects zones the runtime does not know", () => {
    expect(parseWith(CreateProjectSchema, { ...base, zonaHoraria: "Hora del centro" })[0]).toContain("zonaHoraria");
    expect(parseWith(UpdateProjectSchema, { zonaHoraria: "GMT-6 Mexico" })[0]).toContain("zonaHoraria");
  });
});

describe("Proyecto capacity", () => {
  const base = { nombre: "Centro", descripcion: "Principal" };
  it("is optional, a whole number of spaces, and can be cleared", () => {
    expect(parseWith(CreateProjectSchema, base)[1]?.capacidad).toBeNull();
    expect(parseWith(CreateProjectSchema, { ...base, capacidad: "120" })[1]?.capacidad).toBe(120);
    expect(parseWith(UpdateProjectSchema, { nombre: "Otra" })[1]?.capacidad).toBeUndefined();
    expect(parseWith(UpdateProjectSchema, { capacidad: "" })[1]?.capacidad).toBeNull();
    for (const capacidad of ["0", "-5", "12.5", "muchos", 100_001]) {
      expect(parseWith(CreateProjectSchema, { ...base, capacidad })[0]).toContain("capacidad");
    }
  });
});
