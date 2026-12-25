import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";
import * as schema from "./schema";

const { Pool } = pg;

if (!process.env.DATABASE_URL) {
  throw new Error(
    "DATABASE_URL must be set. Did you forget to provision a database?",
  );
}

export const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  max: Number(process.env.DATABASE_CONNECTIONS) || 10,
  // Say so after a while instead of leaving a page waiting forever.
  connectionTimeoutMillis: 15_000,
  keepAlive: true,
});
// A connection the database closes while nobody uses it (a restart, for example) is replaced on the
// next request. Without this line it would stop the whole server.
pool.on("error", err => console.error("A database connection was lost and will be replaced:", err.message));
export const db = drizzle(pool, { schema });

export * from "./schema";
