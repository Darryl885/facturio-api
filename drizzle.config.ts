import { config } from "dotenv";
import { defineConfig } from "drizzle-kit";

config({ quiet: true });
const url = process.env["DATABASE_URL"];

export default defineConfig({
  dialect: "postgresql",
  schema: "./src/db/schema.ts",
  out: "./drizzle",
  // `generate` et `check` n'ont pas besoin de base ; `migrate` et `push` si.
  ...(url ? { dbCredentials: { url } } : {}),
  strict: true,
  verbose: true,
});
