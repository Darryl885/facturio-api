import { randomBytes } from "node:crypto";
import { fileURLToPath } from "node:url";
import { config } from "dotenv";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import pg from "pg";

// .env en priorité ; .env.example en repli pour que `npm test` marche juste après `docker compose up`.
config({ path: [".env", ".env.example"], quiet: true });

export interface TestDatabase {
  url: string;
  drop(): Promise<void>;
}

async function withAdmin<T>(fn: (pool: pg.Pool) => Promise<T>): Promise<T> {
  const adminUrl = process.env["TEST_ADMIN_DATABASE_URL"];
  if (adminUrl === undefined || adminUrl === "") throw new Error("TEST_ADMIN_DATABASE_URL is required");
  const admin = new pg.Pool({ connectionString: adminUrl, max: 1 });
  try {
    return await fn(admin);
  } finally {
    await admin.end();
  }
}

/** Crée une base PostgreSQL jetable, y applique les VRAIES migrations Drizzle, et la supprime à la fin. */
export async function createTestDatabase(): Promise<TestDatabase> {
  const name = `facturio_api_test_${randomBytes(6).toString("hex")}`; // hex : sûr à interpoler
  await withAdmin((admin) => admin.query(`CREATE DATABASE "${name}"`));

  const url = new URL(process.env["TEST_ADMIN_DATABASE_URL"] ?? "");
  url.pathname = `/${name}`;
  const pool = new pg.Pool({ connectionString: url.toString(), max: 1 });
  try {
    await migrate(drizzle(pool), { migrationsFolder: fileURLToPath(new URL("../../drizzle", import.meta.url)) });
  } finally {
    await pool.end();
  }
  return {
    url: url.toString(),
    drop: () => withAdmin((admin) => admin.query(`DROP DATABASE IF EXISTS "${name}" WITH (FORCE)`)).then(() => undefined),
  };
}
