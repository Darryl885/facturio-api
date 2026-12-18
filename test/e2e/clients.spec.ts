import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestApp, makeClient, makeInvoice, uniq, type TestApp } from "../helpers/app.js";

let t: TestApp;
beforeAll(async () => {
  t = await createTestApp();
});
afterAll(async () => {
  await t.close();
});

describe("POST /v1/clients", () => {
  it("201 : crée et normalise (trim, email en minuscules)", async () => {
    const n = uniq();
    const res = await t.http().post("/v1/clients").send({ name: `  Ana ${n}  `, email: ` ANA${n}@Example.TEST ` });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ name: `Ana ${n}`, email: `ana${n}@example.test` });
    expect(res.body.id).toEqual(expect.any(Number));
    expect(res.body.createdAt).toEqual(expect.any(String));
  });
  it("409 : email déjà utilisé (insensible à la casse)", async () => {
    const c = await makeClient(t);
    const res = await t.http().post("/v1/clients").send({ name: "Autre", email: c.email.toUpperCase() });
    expect(res.status).toBe(409);
    expect(res.body).toMatchObject({ statusCode: 409, code: "CONFLICT", message: "A client with this email already exists" });
  });
  it("400 : email invalide, avec détail par champ", async () => {
    const res = await t.http().post("/v1/clients").send({ name: "X", email: "pas-un-email" });
    expect(res.status).toBe(400);
    expect(res.body.code).toBe("VALIDATION_ERROR");
    expect(res.body.details).toEqual([expect.objectContaining({ field: "email" })]);
  });
  it("400 : propriété inconnue", async () => {
    const res = await t.http().post("/v1/clients").send({ name: "X", email: "x@example.test", role: "admin" });
    expect(res.status).toBe(400);
  });
  it("400 : corps vide", async () => {
    expect((await t.http().post("/v1/clients").send({})).status).toBe(400);
  });
  it("400 : caractère de contrôle dans le nom", async () => {
    const res = await t.http().post("/v1/clients").send({ name: "bad\u0007name", email: `c${uniq()}@example.test` });
    expect(res.status).toBe(400);
  });
  it("201 : un payload d'injection est stocké littéralement, les tables survivent", async () => {
    const payload = "Robert'); DROP TABLE clients;--";
    const res = await t.http().post("/v1/clients").send({ name: payload, email: `inj${uniq()}@example.test` });
    expect(res.status).toBe(201);
    expect(res.body.name).toBe(payload);
    expect((await t.http().get("/v1/clients")).status).toBe(200);
  });
});

describe("GET /v1/clients/:id", () => {
  it("200", async () => {
    const c = await makeClient(t);
    const res = await t.http().get(`/v1/clients/${c.id}`);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ id: c.id, email: c.email });
  });
  it("404 : client inexistant", async () => {
    const res = await t.http().get("/v1/clients/999999");
    expect(res.status).toBe(404);
    expect(res.body).toMatchObject({ statusCode: 404, code: "NOT_FOUND" });
  });
  it.each(["abc", "0", "-1", "99999999999", "1%20OR%201=1"])("400 : id invalide %s", async (id) => {
    expect((await t.http().get(`/v1/clients/${id}`)).status).toBe(400);
  });
});

describe("GET /v1/clients (liste)", () => {
  it("200 : pagination et recherche", async () => {
    const tag = `pg${uniq()}x`;
    for (let i = 0; i < 3; i++) await makeClient(t, { name: `${tag} client ${i}` });
    const page1 = await t.http().get(`/v1/clients?q=${tag}&limit=2&offset=0`);
    expect(page1.status).toBe(200);
    expect(page1.body.data).toHaveLength(2);
    expect(page1.body.meta).toEqual({ total: 3, limit: 2, offset: 0 });
    const page2 = await t.http().get(`/v1/clients?q=${tag}&limit=2&offset=2`);
    expect(page2.body.data).toHaveLength(1);
  });
  it("200 : '%' est cherché littéralement, pas comme joker SQL", async () => {
    await makeClient(t, { name: "Promo 100% Bio" });
    await makeClient(t);
    const res = await t.http().get("/v1/clients?q=%25");
    expect(res.status).toBe(200);
    expect(res.body.data.every((c: { name: string }) => c.name.includes("%"))).toBe(true);
    expect(res.body.meta.total).toBeGreaterThanOrEqual(1);
  });
  it.each(["limit=0", "limit=101", "limit=abc", "offset=-1", "foo=1", "limit=1&limit=2"])("400 : ?%s", async (qs) => {
    expect((await t.http().get(`/v1/clients?${qs}`)).status).toBe(400);
  });
});

describe("PATCH /v1/clients/:id", () => {
  it("200 : modifie uniquement les champs fournis", async () => {
    const c = await makeClient(t);
    const res = await t.http().patch(`/v1/clients/${c.id}`).send({ name: "Nouveau nom" });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ id: c.id, name: "Nouveau nom", email: c.email });
  });
  it("400 : corps vide", async () => {
    const c = await makeClient(t);
    expect((await t.http().patch(`/v1/clients/${c.id}`).send({})).status).toBe(400);
  });
  it("404 : client inexistant", async () => {
    expect((await t.http().patch("/v1/clients/999999").send({ name: "X" })).status).toBe(404);
  });
  it("409 : email déjà pris par un autre client", async () => {
    const a = await makeClient(t);
    const b = await makeClient(t);
    expect((await t.http().patch(`/v1/clients/${b.id}`).send({ email: a.email })).status).toBe(409);
  });
});

describe("DELETE /v1/clients/:id", () => {
  it("204 puis 404", async () => {
    const c = await makeClient(t);
    const del = await t.http().delete(`/v1/clients/${c.id}`);
    expect(del.status).toBe(204);
    expect(del.text).toBe("");
    expect((await t.http().get(`/v1/clients/${c.id}`)).status).toBe(404);
  });
  it("404 : client inexistant", async () => {
    expect((await t.http().delete("/v1/clients/999999")).status).toBe(404);
  });
  it("409 : refusé tant que le client a des factures (FK RESTRICT)", async () => {
    const c = await makeClient(t);
    await makeInvoice(t, c.id);
    const res = await t.http().delete(`/v1/clients/${c.id}`);
    expect(res.status).toBe(409);
    expect(res.body.code).toBe("CONFLICT");
    expect((await t.http().get(`/v1/clients/${c.id}`)).status).toBe(200);
  });
});

describe("GET /v1/clients/:id/invoices", () => {
  it("200 : uniquement les factures du client", async () => {
    const a = await makeClient(t);
    const b = await makeClient(t);
    await makeInvoice(t, a.id);
    await makeInvoice(t, a.id);
    await makeInvoice(t, b.id);
    const res = await t.http().get(`/v1/clients/${a.id}/invoices`);
    expect(res.status).toBe(200);
    expect(res.body.meta.total).toBe(2);
    expect(res.body.data.every((i: { clientId: number }) => i.clientId === a.id)).toBe(true);
  });
  it("404 : client inexistant", async () => {
    expect((await t.http().get("/v1/clients/999999/invoices")).status).toBe(404);
  });
});
