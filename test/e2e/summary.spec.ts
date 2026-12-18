import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestApp, makeClient, makeInvoice, type TestApp } from "../helpers/app.js";

let t: TestApp;
let a: { id: number };
let b: { id: number };
beforeAll(async () => {
  t = await createTestApp();
  a = await makeClient(t);
  b = await makeClient(t);
  await makeInvoice(t, a.id, { amountCents: 1_000, status: "draft" });
  await makeInvoice(t, a.id, { amountCents: 2_500, status: "sent" });
  await makeInvoice(t, a.id, { amountCents: 4_000, status: "paid" });
  await makeInvoice(t, a.id, { amountCents: 700, status: "void" });
  await makeInvoice(t, a.id, { amountCents: 300, status: "paid", currency: "USD" });
  await makeInvoice(t, b.id, { amountCents: 9_000, status: "paid" });
});
afterAll(async () => {
  await t.close();
});

describe("GET /v1/clients/:id/summary", () => {
  it("200 : agrège par devise, sans mélanger EUR et USD, et exclut les factures annulées du total", async () => {
    const res = await t.http().get(`/v1/clients/${a.id}/summary`);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      clientId: a.id,
      byCurrency: [
        { currency: "EUR", invoiceCount: 4, draftCents: 1_000, outstandingCents: 2_500, paidCents: 4_000, totalCents: 7_500 },
        { currency: "USD", invoiceCount: 1, draftCents: 0, outstandingCents: 0, paidCents: 300, totalCents: 300 },
      ],
    });
  });
  it("200 : client sans facture -> tableau vide", async () => {
    const c = await makeClient(t);
    const res = await t.http().get(`/v1/clients/${c.id}/summary`);
    expect(res.status).toBe(200);
    expect(res.body.byCurrency).toEqual([]);
  });
  it("404 : client inexistant", async () => {
    expect((await t.http().get("/v1/clients/999999/summary")).status).toBe(404);
  });
});

describe("GET /v1/invoices/summary", () => {
  it("200 : agrégat global et nombre de clients", async () => {
    const res = await t.http().get("/v1/invoices/summary");
    expect(res.status).toBe(200);
    const { rows } = await t.sql.query<{ n: number }>("SELECT count(*)::int AS n FROM clients");
    expect(res.body.clientCount).toBe(rows[0]?.n); // indépendant de l'ordre des tests
    expect(res.body.byCurrency[0]).toEqual({
      currency: "EUR",
      invoiceCount: 5,
      draftCents: 1_000,
      outstandingCents: 2_500,
      paidCents: 13_000,
      totalCents: 16_500,
    });
  });
  it("la route 'summary' n'est pas confondue avec un :id", async () => {
    expect((await t.http().get("/v1/invoices/summary")).status).toBe(200);
  });
});
