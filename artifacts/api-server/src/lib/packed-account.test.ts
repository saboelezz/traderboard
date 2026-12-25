import assert from "node:assert/strict";
import { test } from "node:test";
import { gzipSync } from "node:zlib";
import { readPacked } from "./packed-account.ts";

const pack = (v: unknown) => gzipSync(JSON.stringify(v));

test("a packed account is read, anything else is refused", async () => {
  assert.deepEqual(await readPacked(pack({ traderboard: 1, tables: { trades: [{ id: 5 }] } })), { trades: [{ id: 5 }] });
  assert.equal(await readPacked(Buffer.from("nonsense")), null);
  assert.equal(await readPacked(pack({ tables: { trades: [] } })), null);
  assert.equal(await readPacked(pack({ traderboard: 1, tables: { trades: "x" } })), null);
  assert.equal(await readPacked(pack({ traderboard: 1, tables: { trades: [null] } })), null);
  assert.equal(await readPacked(pack(null)), null);
});
