import { envs } from "./envs.plugin";

export type LogLevel = "debug" | "info" | "warn" | "error";

const ORDER: Record<LogLevel, number> = { debug: 10, info: 20, warn: 30, error: 40 };
const SENSITIVE_KEY = /^(password|newPassword|currentPassword|token|accessToken|refreshToken|syncToken|secret|clientSecret|authorization|cookie|jwt)$/i;

const redact = (value: unknown, depth = 0): unknown => {
  if (depth > 4 || value === null || typeof value !== "object" || value instanceof Error || value instanceof Date) return value;
  if (Array.isArray(value)) return value.map((item) => redact(item, depth + 1));
  return Object.fromEntries(
    Object.entries(value).map(([key, item]) => [key, SENSITIVE_KEY.test(key) ? "[oculto]" : redact(item, depth + 1)]),
  );
};

const write = (level: LogLevel, message: string, meta: unknown[]) => {
  if (ORDER[level] < ORDER[envs.LOG_LEVEL]) return;
  console[level](`${new Date().toISOString()} ${level.toUpperCase()} ${message}`, ...meta.map((item) => redact(item)));
};

/** The only place that writes to the console: level from LOG_LEVEL, sensitive keys hidden. */
export const logger = {
  debug: (message: string, ...meta: unknown[]) => write("debug", message, meta),
  info: (message: string, ...meta: unknown[]) => write("info", message, meta),
  warn: (message: string, ...meta: unknown[]) => write("warn", message, meta),
  error: (message: string, ...meta: unknown[]) => write("error", message, meta),
};
