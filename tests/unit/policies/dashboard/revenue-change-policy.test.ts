import { describe, expect, it } from "vitest";
import { change } from "../../../../src/domain/policies/dashboard/revenue-change-policy";

describe("change", () => {
  it.each([
    [150, 100, 50],
    [50, 100, -50],
    [100, 100, 0],
    [0, 100, -100],
    [-50, 100, -150],
    [4, 3, 33.3],
    [2, 3, -33.3],
  ])("calculates the percentage change from %s and %s as %s", (current, previous, expected) => {
    expect(change(current, previous)).toBe(expected);
  });

  it.each([0, -100])("returns null for a non-positive previous value (%s)", (previous) => {
    expect(change(100, previous)).toBeNull();
  });
});
