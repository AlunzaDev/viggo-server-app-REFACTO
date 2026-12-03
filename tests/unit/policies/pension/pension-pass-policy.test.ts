import { describe, expect, it } from "vitest";
import type { PensionPassFinancialOperation } from "../../../../src/domain/datasources/pension/pension-pass.datasource";
import { PensionPassEntity } from "../../../../src/domain/entities/pension/pension-pass.entity";
import { ensureOwner, isSamePrecontract } from "../../../../src/domain/policies/pension/pension-pass-policy";

const pass = (overrides: Partial<PensionPassEntity> = {}): PensionPassEntity => new PensionPassEntity({
  id: "pass-1", usuario: "user-1", name: "Test", pension: "pension-1",
  idPass: "card-1", vigent: false, antiPassback: true, inParking: false,
  created: 0, from: 0, to: 0, estado: true, ...overrides,
});
const operation: PensionPassFinancialOperation = {
  key: "operation-key-123", type: "precontract", months: 2, from: 0, to: 100, processedAt: 0,
};
const replay = { pensionPass: pass(), operation };

describe("isSamePrecontract", () => {
  it("reconoce la misma precontratación", () => {
    expect(isSamePrecontract(replay, "user-1", "pension-1", 2)).toBe(true);
  });
  it("rechaza un usuario distinto", () => {
    expect(isSamePrecontract(replay, "user-2", "pension-1", 2)).toBe(false);
  });
  it("rechaza una pensión distinta", () => {
    expect(isSamePrecontract(replay, "user-1", "pension-2", 2)).toBe(false);
  });
  it("rechaza meses distintos", () => {
    expect(isSamePrecontract(replay, "user-1", "pension-1", 3)).toBe(false);
  });
  it("rechaza otro tipo de operación", () => {
    expect(isSamePrecontract({ ...replay, operation: { ...operation, type: "renew" } }, "user-1", "pension-1", 2)).toBe(false);
  });
  it("rechaza una operación ausente", () => {
    expect(isSamePrecontract({ ...replay, operation: null }, "user-1", "pension-1", 2)).toBe(false);
  });
  it("trata un usuario nulo como cadena vacía", () => {
    expect(isSamePrecontract({ ...replay, pensionPass: pass({ usuario: null }) }, "", "pension-1", 2)).toBe(true);
  });
});

describe("ensureOwner", () => {
  it("permite al propietario", () => {
    expect(() => ensureOwner(pass(), "user-1")).not.toThrow();
  });
  it("rechaza a otro usuario", () => {
    expect(() => ensureOwner(pass(), "user-2"))
      .toThrow(expect.objectContaining({ name: "CustomError", statusCode: 401, code: "UNAUTHORIZED", message: "La pension pass no pertenece al usuario" }));
  });
  it("rechaza un pase sin propietario", () => {
    expect(() => ensureOwner(pass({ usuario: null }), "user-1"))
      .toThrow(expect.objectContaining({ name: "CustomError", statusCode: 401, code: "UNAUTHORIZED", message: "La pension pass no pertenece al usuario" }));
  });
  it("rechaza un propietario vacío aunque coincida con el usuario", () => {
    expect(() => ensureOwner(pass({ usuario: "" }), ""))
      .toThrow(expect.objectContaining({ name: "CustomError", statusCode: 401, code: "UNAUTHORIZED", message: "La pension pass no pertenece al usuario" }));
  });
});
