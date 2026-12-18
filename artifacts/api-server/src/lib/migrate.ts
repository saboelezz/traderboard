import { migrate } from "drizzle-orm/node-postgres/migrator";
import { db } from "@workspace/db";
import { logger } from "./logger";

/**
 * Creates or updates the database tables from lib/db/drizzle before the server starts.
 * Each setup file runs once; the database remembers which ones it has had.
 * Make a new file after changing a table: pnpm --filter @workspace/db generate
 */
export async function migrateDatabase(dir: string) {
  await migrate(db, { migrationsFolder: dir });
  logger.info({ dir }, "Database is up to date");
}
