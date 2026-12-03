/** Wait before each retry of a failed command, by attempts made. */
const BACKOFF_MS = [0, 30_000, 120_000, 300_000, 900_000];

export const nextRetryAt = (attempts: number, now: number) => now + BACKOFF_MS[Math.min(Math.max(attempts, 0), BACKOFF_MS.length - 1)];
