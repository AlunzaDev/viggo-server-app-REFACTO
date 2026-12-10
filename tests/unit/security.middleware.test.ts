import express from "express";
import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import { afterEach, describe, expect, it } from "vitest";
import { apiRateLimit, securityHeaders } from "../../src/presentation/middlewares/security.middleware";

const servers: Server[] = [];

const start = async (maxRequests: number) => {
  const app = express();
  app.use(securityHeaders);
  app.use(apiRateLimit({ windowMs: 60_000, maxRequests, exempt: ["/api/health"] }));
  app.get(["/api/items", "/api/health", "/static.png"], (_req, res) => res.json({ ok: true }));
  const server = app.listen(0);
  servers.push(server);
  await new Promise((resolve) => server.once("listening", resolve));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  return (path: string) => fetch(base + path);
};

afterEach(async () => {
  await Promise.all(servers.splice(0).map((server) => new Promise((resolve) => server.close(resolve))));
});

describe("securityHeaders", () => {
  it("sets helmet headers without CSP and allows cross-origin resources", async () => {
    const get = await start(100);
    const response = await get("/api/items");
    expect(response.headers.get("x-content-type-options")).toBe("nosniff");
    expect(response.headers.get("x-frame-options")).toBe("SAMEORIGIN");
    expect(response.headers.get("content-security-policy")).toBeNull();
    expect(response.headers.get("cross-origin-resource-policy")).toBe("cross-origin");
  });
});

describe("apiRateLimit", () => {
  it("answers 429 with the contract body once an address passes the limit", async () => {
    const get = await start(3);
    for (let call = 0; call < 3; call += 1) expect((await get("/api/items")).status).toBe(200);
    const blocked = await get("/api/items");
    expect(blocked.status).toBe(429);
    expect(Number(blocked.headers.get("retry-after"))).toBeGreaterThan(0);
    expect(await blocked.json()).toMatchObject({ ok: false, statusCode: 429, code: "TOO_MANY_REQUESTS" });
  });

  it("never counts exempt paths or anything outside /api", async () => {
    const get = await start(1);
    for (let call = 0; call < 5; call += 1) {
      expect((await get("/api/health")).status).toBe(200);
      expect((await get("/static.png")).status).toBe(200);
    }
    expect((await get("/api/items")).status).toBe(200);
    expect((await get("/api/items")).status).toBe(429);
  });
});
