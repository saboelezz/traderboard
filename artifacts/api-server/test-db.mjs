// Tests that need a database (src/**/*.dbtest.ts). Each run makes a database of its own and removes it again.
// TEST_DATABASE_URL=postgres://user:password@host:port/postgres pnpm --filter @workspace/api-server test:db
import { spawnSync } from "node:child_process";
import { globSync, readFileSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { build } from "esbuild";

const server = process.env.TEST_DATABASE_URL;
if (!server) { console.error("Set TEST_DATABASE_URL to a PostgreSQL server where databases can be made."); process.exit(1); }
const here = import.meta.dirname, root = `${here}/../../lib/db`, out = `${here}/dist/test`;
const pg = createRequire(`${root}/package.json`)("pg");
const name = `tb_test_${process.pid}`, url = Object.assign(new URL(server), { pathname: `/${name}` }).href;
const admin = new pg.Client(server);
await admin.connect();
await admin.query(`create database ${name}`);
let status = 1;
try {
  const db = new pg.Client(url);
  await db.connect();
  for (const file of globSync(`${root}/drizzle/*.sql`).sort()) await db.query(readFileSync(file, "utf8").replaceAll("--> statement-breakpoint", ""));
  await db.end();
  await build({
    entryPoints: globSync(`${here}/src/**/*.dbtest.ts`), outdir: out, outExtension: { ".js": ".mjs" }, bundle: true, platform: "node", format: "esm", logLevel: "error",
    external: ["pg-native"], banner: { js: "import { createRequire as r } from 'node:module'; const require = r(import.meta.url);" },
  });
  status = spawnSync(process.execPath, ["--test", ...globSync(`${out}/**/*.mjs`)], { stdio: "inherit", env: { ...process.env, DATABASE_URL: url, EXCHANGE_KEYS_SECRET: "only-for-tests-1234567890-abcdef", LOG_LEVEL: "silent", NODE_ENV: "production" } }).status ?? 1;
} finally {
  rmSync(out, { recursive: true, force: true });
  await admin.query(`drop database ${name} with (force)`);
  await admin.end();
}
process.exit(status);
