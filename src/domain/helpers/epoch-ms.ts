/** A stored date as epoch ms; undefined when it is missing or invalid. */
export const toEpochMs = (value: unknown): number | undefined => {
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? undefined : value.getTime();
  return typeof value === "number" && Number.isFinite(value) ? value : undefined;
};
