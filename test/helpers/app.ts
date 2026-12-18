import type { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import pg from "pg";
import request from "supertest";
import { AppModule } from "../../src/app.module.js";
import { configureApp } from "../../src/app.setup.js";
import { createTestDatabase, type TestDatabase } from "./test-db.js";

export interface TestApp {
  app: INestApplication;
  db: TestDatabase;
  http(): ReturnType<typeof request>;
  /** Connexion SQL directe à la base jetable (pour contourner l'API dans les tests d'intégrité). */
  sql: pg.Pool;
  close(): Promise<void>;
}

export async function createTestApp(): Promise<TestApp> {
  const db = await createTestDatabase();
  process.env["DATABASE_URL"] = db.url;
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
  const app = moduleRef.createNestApplication({ logger: false });
  configureApp(app); // exactement la config de production
  await app.init();
  const sql = new pg.Pool({ connectionString: db.url, max: 2 });
  return {
    app,
    db,
    sql,
    http: () => request(app.getHttpServer()),
    close: async () => {
      await sql.end();
      await app.close();
      await db.drop();
    },
  };
}

let counter = 0;
export const uniq = (): number => ++counter;

export async function makeClient(t: TestApp, overrides: Record<string, unknown> = {}) {
  const n = uniq();
  const res = await t.http().post("/v1/clients").send({ name: `Client ${n}`, email: `client${n}@example.test`, ...overrides });
  if (res.status !== 201) throw new Error(`makeClient failed: ${res.status} ${JSON.stringify(res.body)}`);
  return res.body as { id: number; name: string; email: string };
}

export async function makeInvoice(t: TestApp, clientId: number, overrides: Record<string, unknown> = {}) {
  const n = uniq();
  const res = await t
    .http()
    .post("/v1/invoices")
    .send({ clientId, number: `INV-${n}`, amountCents: 10_000, issuedOn: "2026-03-01", ...overrides });
  if (res.status !== 201) throw new Error(`makeInvoice failed: ${res.status} ${JSON.stringify(res.body)}`);
  return res.body as { id: number; number: string; amountCents: number; status: string; currency: string };
}
