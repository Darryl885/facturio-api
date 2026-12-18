import { Global, Inject, Injectable, Logger, Module, type OnModuleDestroy } from "@nestjs/common";
import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import pg from "pg";
import { loadEnv } from "../config/env.js";
import { DRIZZLE, PG_POOL } from "./db.constants.js";
import * as schema from "./schema.js";

export type Db = NodePgDatabase<typeof schema>;

@Injectable()
class PoolCloser implements OnModuleDestroy {
  constructor(@Inject(PG_POOL) private readonly pool: pg.Pool) {}
  async onModuleDestroy(): Promise<void> {
    await this.pool.end();
  }
}

@Global()
@Module({
  providers: [
    {
      provide: PG_POOL,
      useFactory: (): pg.Pool => {
        const pool = new pg.Pool({
          connectionString: loadEnv().databaseUrl,
          max: 10,
          idleTimeoutMillis: 10_000,
          connectionTimeoutMillis: 5_000,
          statement_timeout: 5_000,
        });
        // Une erreur sur une connexion inactive ne doit pas faire tomber le process.
        pool.on("error", (e) => new Logger("pg").error(`idle client error: ${e.message}`));
        return pool;
      },
    },
    { provide: DRIZZLE, inject: [PG_POOL], useFactory: (pool: pg.Pool): Db => drizzle(pool, { schema }) },
    PoolCloser,
  ],
  exports: [DRIZZLE, PG_POOL],
})
export class DbModule {}
