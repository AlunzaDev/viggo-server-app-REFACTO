import express from "express";
import multer from "multer";
import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { apiNotFoundMiddleware, errorHandlerMiddleware } from "../../src/presentation/middlewares/error-handler.middleware";

const app = express();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 } });
app.use(express.json({ limit: "1kb" }));
app.post("/api/echo", (req, res) => { res.json(req.body); });
app.post("/api/upload", upload.single("file"), (_req, res) => { res.json({ ok: true }); });
app.use("/api", apiNotFoundMiddleware);
app.use((_req, res) => { res.status(404).json({ error: "Ruta no encontrada" }); });
app.use(errorHandlerMiddleware);

let server: Server;
let baseUrl: string;
beforeAll(async () => {
    server = await new Promise<Server>((resolve) => {
        const listening = app.listen(0, "127.0.0.1", () => resolve(listening));
    });
    baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(async () => {
    if (server) await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
});

const assertError = async (response: Response, status: number, message: string, code: string, details: object | null = null) => {
    expect(response.status).toBe(status);
    expect(response.headers.get("content-type")).toContain("application/json");
    expect(await response.json()).toEqual({ ok: false, message, error: message, statusCode: status, code, details });
};
const json = (body: string) => ({ method: "POST", headers: { "Content-Type": "application/json" }, body });

describe("Manejador global de errores", () => {
    it("responde 400 por JSON mal formado", async () => {
        await assertError(await fetch(`${baseUrl}/api/echo`, json("{mal")), 400, "El cuerpo de la solicitud no es JSON válido", "BAD_REQUEST");
    });

    it("responde 413 por cuerpo demasiado grande", async () => {
        await assertError(await fetch(`${baseUrl}/api/echo`, json(JSON.stringify({ x: "a".repeat(2048) }))), 413, "El cuerpo de la solicitud es demasiado grande", "PAYLOAD_TOO_LARGE");
    });

    it("responde 404 uniforme para una ruta API inexistente", async () => {
        await assertError(await fetch(`${baseUrl}/api/no-existe`), 404, "Ruta no encontrada", "NOT_FOUND");
    });

    it("conserva el 404 fuera de API", async () => {
        const response = await fetch(`${baseUrl}/api-ajena`);
        expect(response.status).toBe(404);
        expect(await response.json()).toEqual({ error: "Ruta no encontrada" });
    });

    it("responde 413 por Multer LIMIT_FILE_SIZE no interceptado", async () => {
        const form = new FormData();
        form.append("file", new Blob(["contenido mayor a diez bytes"]), "a.txt");
        await assertError(await fetch(`${baseUrl}/api/upload`, { method: "POST", body: form }), 413, "El archivo excede el tamaño permitido", "PAYLOAD_TOO_LARGE", { code: "LIMIT_FILE_SIZE" });
    });

    it("responde 400 por otro error Multer no interceptado", async () => {
        const form = new FormData();
        form.append("otro", new Blob(["a"]), "a.txt");
        await assertError(await fetch(`${baseUrl}/api/upload`, { method: "POST", body: form }), 400, "Campo de archivo no esperado", "BAD_REQUEST", { code: "LIMIT_UNEXPECTED_FILE" });
    });
});
