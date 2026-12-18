import { describe, expect, it } from "vitest";
import { hasModuleLevel, levelForMethod, normalizeModuleLevels } from "../../src/domain/constants";

describe("levelForMethod", () => {
  it.each([
    ["GET", "view"],
    ["HEAD", "view"],
    ["DELETE", "full"],
    ["POST", "edit"],
    ["PUT", "edit"],
    ["PATCH", "edit"],
  ] as const)("asigna %s a %s", (method, level) => {
    expect(levelForMethod(method)).toBe(level);
  });
});

describe("normalizeModuleLevels", () => {
  it("fills missing and invalid levels with full", () => {
    expect(normalizeModuleLevels(["projects", "users", "payments"], { projects: "view", users: "owner" })).toEqual({
      projects: "view",
      users: "full",
      payments: "full",
    });
  });

  it("ignores keys that are not in modules", () => {
    expect(normalizeModuleLevels(["projects"], { projects: "edit", users: "view" })).toEqual({ projects: "edit" });
  });

  it("treats a value that is not an object as no levels", () => {
    expect(normalizeModuleLevels(["projects"], null)).toEqual({ projects: "full" });
    expect(normalizeModuleLevels(["projects"], ["view"])).toEqual({ projects: "full" });
  });
});

describe("hasModuleLevel", () => {
  it("orders the levels as view < edit < full", () => {
    expect(hasModuleLevel({ projects: "view" }, "projects", "view")).toBe(true);
    expect(hasModuleLevel({ projects: "view" }, "projects", "edit")).toBe(false);
    expect(hasModuleLevel({ projects: "edit" }, "projects", "edit")).toBe(true);
    expect(hasModuleLevel({ projects: "edit" }, "projects", "full")).toBe(false);
    expect(hasModuleLevel({ projects: "full" }, "projects", "full")).toBe(true);
  });

  it("counts a module without a level as full", () => {
    expect(hasModuleLevel({}, "projects", "full")).toBe(true);
  });
});
