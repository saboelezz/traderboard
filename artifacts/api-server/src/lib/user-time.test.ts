import { test } from "node:test";
import assert from "node:assert/strict";
import { clockFor, requestRange } from "./user-time.ts";

test("dates from a form are read without touching the address, which Express keeps locked", () => {
  const req = Object.defineProperty({}, "query", { get: () => ({ from: "2026-01-01" }) }) as { query: Record<string, string> };
  const clock = clockFor("UTC");
  assert.equal(requestRange(req, clock)!.start!.toISOString(), "2026-01-01T00:00:00.000Z");
  assert.equal(requestRange(req, clock, { from: "2026-03-05" })!.start!.toISOString(), "2026-03-05T00:00:00.000Z");
  assert.deepEqual(requestRange(req, clock, { from: "", to: undefined }), { start: null, end: null });
  assert.equal(requestRange(req, clock, { from: "05/03/2026" }), null);
});
