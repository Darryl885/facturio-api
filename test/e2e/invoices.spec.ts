import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestApp, makeClient, makeInvoice, uniq, type TestApp } from "../helpers/app.js";

let t: TestApp;
let client: { id: number; name: string; email: string };
beforeAll(async () => {
  t = await createTestApp();
  client = await makeClient(t);
});
afterAll(async () => {
  await t.close();
});

const post = (body: Record<string, unknown>) =>
  t.http().post("/v1/invoices").send({ clientId: client.id, number: `INV-${uniq()}`, amountCents: 5_000, issuedOn: "2026-03-01", ...body });

describe("POST /v1/invoices", () => {
  it("201 : valeurs par défaut EUR / draft", async () => {
    const res = await post({});
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ clientId: client.id, amountCents: 5_000, currency: "EUR", status: "draft", issuedOn: "2026-03-01" });
  });
  it("400 INVALID_REFERENCE : client inexistant (FK)", async () => {
    const res = await post({ clientId: 999_999 });
    expect(res.status).toBe(400);
    expect(res.body.code).toBe("INVALID_REFERENCE");
  });
  it.each([0, -5, 12.5, "100", 1_000_000_000_001, null])("400 : amountCents=%j", async (amountCents) => {
    const res = await post({ amountCents });
    expect(res.status).toBe(400);
    expect(res.body.code).toBe("VALIDATION_ERROR");
  });
  it.each(["2026-02-31", "2026-1-5", "01/03/2026", "pas-une-date"])("400 : issuedOn=%s", async (issuedOn) => {
    expect((await post({ issuedOn })).status).toBe(400);
  });
  it("400 : devise en minuscules, statut inconnu", async () => {
    expect((await post({ currency: "eur" })).status).toBe(400);
    expect((await post({ status: "hacked" })).status).toBe(400);
  });
  it("409 : numéro de facture déjà utilisé", async () => {
    const first = await post({});
    const res = await post({ number: first.body.number });
    expect(res.status).toBe(409);
    expect(res.body.message).toBe("An invoice with this number already exists");
  });
  it("400 : payload d'injection dans number, et les tables survivent", async () => {
    const res = await post({ number: "x'; DROP TABLE invoices;--" });
    expect(res.status).toBe(400);
    expect((await t.http().get("/v1/invoices")).status).toBe(200);
  });
  it("la base rejette elle-même un montant négatif, même en contournant l'API", async () => {
    await expect(
      t.sql.query("INSERT INTO invoices (client_id, number, amount_cents, issued_on) VALUES ($1, 'RAW-1', -1, '2026-01-01')", [client.id]),
    ).rejects.toMatchObject({ code: "23514" });
  });
});

describe("GET /v1/invoices/:id", () => {
  it("200 : inclut le client lié", async () => {
    const inv = await makeInvoice(t, client.id);
    const res = await t.http().get(`/v1/invoices/${inv.id}`);
    expect(res.status).toBe(200);
    expect(res.body.client).toEqual({ id: client.id, name: client.name, email: client.email });
  });
  it("404 : facture inexistante", async () => {
    expect((await t.http().get("/v1/invoices/999999")).status).toBe(404);
  });
  it("400 : id invalide", async () => {
    expect((await t.http().get("/v1/invoices/abc")).status).toBe(400);
  });
});

describe("GET /v1/invoices (liste et filtres)", () => {
  it("filtre par status, clientId et période", async () => {
    const c = await makeClient(t);
    await makeInvoice(t, c.id, { status: "paid", issuedOn: "2026-01-10" });
    await makeInvoice(t, c.id, { status: "sent", issuedOn: "2026-02-10" });
    await makeInvoice(t, c.id, { status: "sent", issuedOn: "2026-03-10" });

    const base = `/v1/invoices?clientId=${c.id}`;
    expect((await t.http().get(base)).body.meta.total).toBe(3);
    expect((await t.http().get(`${base}&status=sent`)).body.meta.total).toBe(2);
    expect((await t.http().get(`${base}&from=2026-02-01&to=2026-02-28`)).body.meta.total).toBe(1);
    const sorted = (await t.http().get(base)).body.data.map((i: { issuedOn: string }) => i.issuedOn);
    expect(sorted).toEqual(["2026-03-10", "2026-02-10", "2026-01-10"]);
  });
  it("400 : from > to, status inconnu, date invalide", async () => {
    expect((await t.http().get("/v1/invoices?from=2026-03-01&to=2026-01-01")).status).toBe(400);
    expect((await t.http().get("/v1/invoices?status=nope")).status).toBe(400);
    expect((await t.http().get("/v1/invoices?from=2026-02-31")).status).toBe(400);
  });
});

describe("PATCH /v1/invoices/:id", () => {
  it("200 : change le statut", async () => {
    const inv = await makeInvoice(t, client.id);
    const res = await t.http().patch(`/v1/invoices/${inv.id}`).send({ status: "paid" });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ id: inv.id, status: "paid", currency: "EUR", amountCents: 10_000 });
  });
  it("400 : on ne peut pas changer le client d'une facture", async () => {
    const inv = await makeInvoice(t, client.id);
    expect((await t.http().patch(`/v1/invoices/${inv.id}`).send({ clientId: 1 })).status).toBe(400);
  });
  it("400 : montant invalide ou corps vide", async () => {
    const inv = await makeInvoice(t, client.id);
    expect((await t.http().patch(`/v1/invoices/${inv.id}`).send({ amountCents: -1 })).status).toBe(400);
    expect((await t.http().patch(`/v1/invoices/${inv.id}`).send({})).status).toBe(400);
  });
  it("404 : facture inexistante", async () => {
    expect((await t.http().patch("/v1/invoices/999999").send({ status: "paid" })).status).toBe(404);
  });
  it("409 : numéro déjà pris", async () => {
    const a = await makeInvoice(t, client.id);
    const b = await makeInvoice(t, client.id);
    expect((await t.http().patch(`/v1/invoices/${b.id}`).send({ number: a.number })).status).toBe(409);
  });
});

describe("DELETE /v1/invoices/:id", () => {
  it("204 puis 404", async () => {
    const inv = await makeInvoice(t, client.id);
    expect((await t.http().delete(`/v1/invoices/${inv.id}`)).status).toBe(204);
    expect((await t.http().get(`/v1/invoices/${inv.id}`)).status).toBe(404);
  });
  it("404 : facture inexistante", async () => {
    expect((await t.http().delete("/v1/invoices/999999")).status).toBe(404);
  });
});
