const TRUE_VALUES = ["true", "1", "yes", "on"];
const FALSE_VALUES = ["false", "0", "no", "off"];

export const parseBooleanField = (value: unknown): boolean | undefined => {
  if (typeof value === "boolean") return value;
  if (typeof value !== "string") return undefined;

  const normalized = value.trim().toLowerCase();
  if (TRUE_VALUES.includes(normalized)) return true;
  if (FALSE_VALUES.includes(normalized)) return false;

  return undefined;
};

const parseJsonText = (value: string, empty: unknown, accept: (parsed: unknown) => boolean): unknown => {
  const normalized = value.trim();
  if (!normalized) return empty;

  try {
    const parsed: unknown = JSON.parse(normalized);
    return accept(parsed) ? parsed : value;
  } catch {
    return value;
  }
};

export const parseArrayField = (value: unknown): unknown =>
  typeof value === "string" ? parseJsonText(value, [], Array.isArray) : value;

export const parseCoordinatesField = (value: unknown): unknown =>
  typeof value === "string" ? parseJsonText(value, undefined, Array.isArray) : value;

export const parseJsonField = (value: unknown): unknown =>
  typeof value === "string" ? parseJsonText(value, undefined, () => true) : value;
