import app from "./app";
import { logger } from "./lib/logger";
import { vapidFromEnv } from "./lib/web-push";
import { startAlertTimer } from "./lib/alert-runner";
import { migrateDatabase } from "./lib/migrate";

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

// Tables are created or updated before any request is answered (MIGRATIONS_DIR, see Dockerfile).
if (process.env["MIGRATIONS_DIR"]) {
  try {
    await migrateDatabase(process.env["MIGRATIONS_DIR"]);
  } catch (err) {
    logger.error({ err }, "Database setup failed");
    process.exit(1);
  }
}

app.listen(port, (err) => {
  if (err) {
    logger.error({ err }, "Error listening on port");
    process.exit(1);
  }

  logger.info({ port }, "Server listening");

  // Phone alerts: checked every minute while awake. A scheduler calling /api/alerts/run covers the rest.
  const vapid = vapidFromEnv();
  if (vapid) startAlertTimer(vapid);
  else logger.info("Phone alerts are off: set VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY and VAPID_SUBJECT to turn them on.");
});
