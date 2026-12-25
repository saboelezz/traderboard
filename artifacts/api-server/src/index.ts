import app from "./app";
import { logger } from "./lib/logger";
import { startSyncTimer } from "./lib/exchange-sync";
import { canStoreKeys } from "./lib/secret-box";
import { migrateDatabase } from "./lib/migrate";
import { checkSettings } from "./lib/guards";
import { pool } from "@workspace/db";

const rawPort = process.env["PORT"];

if (!rawPort) {
  throw new Error(
    "PORT environment variable is required but was not provided.",
  );
}

const port = Number(rawPort);

if (Number.isNaN(port) || port <= 0) {
  throw new Error(`Invalid PORT value: "${rawPort}"`);
}

// A missing setting stops the start, so the host keeps the version that works.
const settings = checkSettings();
for (const text of settings.advice) logger.warn(text);
if (settings.missing.length) {
  logger.error({ missing: settings.missing }, "The site can't start without these settings (LAUNCH.md)");
  process.exit(1);
}

// One forgotten error in the background must not take the site down for everyone.
process.on("unhandledRejection", err => logger.error({ err }, "Unhandled error in the background"));
process.on("uncaughtException", err => {
  logger.fatal({ err }, "The server has to restart");
  setTimeout(() => process.exit(1), 500);
});

// Tables are created or updated before any request is answered (MIGRATIONS_DIR, see Dockerfile).
if (process.env["MIGRATIONS_DIR"]) {
  try {
    await migrateDatabase(process.env["MIGRATIONS_DIR"]);
  } catch (err) {
    logger.error({ err }, "Database setup failed");
    process.exit(1);
  }
}

const server = app.listen(port, (err) => {
  if (err) {
    logger.error({ err }, "Error listening on port");
    process.exit(1);
  }

  logger.info({ port }, "Server listening");

  // Connected exchanges: new trades are read every couple of minutes while awake.
  if (canStoreKeys()) startSyncTimer();
  else logger.info("Automatic exchange updates are off: set EXCHANGE_KEYS_SECRET (a long random text) to turn them on.");
});

// Hosts keep connections open for a while; closing them first would show customers a "bad gateway" page.
server.keepAliveTimeout = 120_000;
server.headersTimeout = 125_000;

// When a new version replaces this one, finish the requests that are running, then stop.
let stopping = false;
const stop = () => {
  if (stopping) return;
  stopping = true;
  logger.info("Stopping");
  server.close(() => { void pool.end().finally(() => process.exit(0)); });
  server.closeIdleConnections();
  setTimeout(() => process.exit(0), 20_000).unref();
};
process.on("SIGTERM", stop);
process.on("SIGINT", stop);
