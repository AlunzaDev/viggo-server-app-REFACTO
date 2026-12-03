import { describe, expect, it } from "vitest";
import { nextRetryAt } from "../../../../src/domain/policies/sync/mobile-command-policy";

describe("nextRetryAt", () => {
  it.each([
    [-1, 0],
    [0, 0],
    [1, 30_000],
    [2, 120_000],
    [3, 300_000],
    [4, 900_000],
    [5, 900_000],
    [100, 900_000],
  ])("uses the existing backoff for %s attempts (%s ms)", (attempts, delay) => {
    const now = 1_000_000;
    expect(nextRetryAt(attempts, now)).toBe(now + delay);
  });
});
