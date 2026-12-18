import { Logger } from "@nestjs/common";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { createTestApp, type TestApp } from "../helpers/app.js";

let t: TestApp;
beforeAll(async () => {
  t = await createTestApp();
});
afterAll(async () => {
  await t.close();
});

describe("gestion d'erreurs", () => {
  it("500 sans fuite SQL : une vraie erreur Postgres (table absente) reste côté serveur", async () => {
    const logged = vi.spyOn(Logger.prototype, "error").mockImplementation(() => undefined);
    await t.sql.query("ALTER TABLE invoices RENAME TO invoices_tmp");
    try {
      const res = await t.http().get("/v1/invoices");
      expect(res.status).toBe(500);
      expect(res.body).toEqual({ statusCode: 500, code: "INTERNAL_ERROR", message: "Internal server error" });
      expect(res.text).not.toMatch(/select|invoices|relation|drizzle|params|42P01/i);
      expect(logged).toHaveBeenCalledOnce(); // le détail est bien journalisé côté serveur
    } finally {
      await t.sql.query("ALTER TABLE invoices_tmp RENAME TO invoices");
      logged.mockRestore();
    }
  });
  it("400 MALFORMED_JSON : corps JSON invalide", async () => {
    const res = await t.http().post("/v1/clients").set("Content-Type", "application/json").send("{pas du json");
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ statusCode: 400, code: "MALFORMED_JSON", message: "Request body is not valid JSON" });
    expect(res.text).not.toMatch(/at .*\.js|node_modules/);
  });
  it("413 : corps trop volumineux", async () => {
    const res = await t.http().post("/v1/clients").send({ name: "x".repeat(200_000), email: "a@example.test" });
    expect(res.status).toBe(413);
    expect(res.body.code).toBe("PAYLOAD_TOO_LARGE");
  });
  it("404 au format JSON pour une route inconnue", async () => {
    const res = await t.http().get("/v1/nope");
    expect(res.status).toBe(404);
    expect(res.body).toMatchObject({ statusCode: 404, code: "NOT_FOUND" });
  });
  it("les en-têtes de sécurité sont posés (helmet) et X-Powered-By est absent", async () => {
    const res = await t.http().get("/v1/health");
    expect(res.headers["x-content-type-options"]).toBe("nosniff");
    expect(res.headers["x-powered-by"]).toBeUndefined();
  });
});

describe("GET /v1/health", () => {
  it("200 quand la base répond", async () => {
    const res = await t.http().get("/v1/health");
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: "ok" });
  });
});
