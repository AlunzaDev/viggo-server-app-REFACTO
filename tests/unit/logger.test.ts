import { afterEach, describe, expect, it, vi } from "vitest";
import { envs } from "../../src/config/plugins/envs.plugin";
import { logger } from "../../src/config/plugins/logger.plugin";

describe("logger", () => {
  afterEach(() => vi.restoreAllMocks());

  it("escribe con fecha y nivel y oculta las llaves sensibles", () => {
    const write = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const error = new Error("falla");
    logger.warn("[prueba] algo", { userId: "u1", password: "x", nested: { token: "t", moduloIdFromToken: "m" } }, error);
    expect(write).toHaveBeenCalledWith(
      expect.stringMatching(/^\d{4}-\d{2}-\d{2}T[\d:.]+Z WARN \[prueba\] algo$/),
      { userId: "u1", password: "[oculto]", nested: { token: "[oculto]", moduloIdFromToken: "m" } },
      error,
    );
  });

  it("no escribe por debajo de LOG_LEVEL", () => {
    const write = vi.spyOn(console, "debug").mockImplementation(() => undefined);
    expect(envs.LOG_LEVEL).toBe("info");
    logger.debug("detalle");
    expect(write).not.toHaveBeenCalled();
  });
});
