import assert from "node:assert/strict";
import { test } from "node:test";
import { checkSettings, counter, visitorAddress } from "./guards.ts";

test("a limit lets the allowed number through, then says how long to wait", () => {
  let t = 0;
  const count = counter(2, 60_000, () => t);
  assert.deepEqual([count("a"), count("a"), count("a")], [0, 0, 60]);
  assert.equal(count("b"), 0); // others are not affected
  t = 45_000;
  assert.equal(count("a"), 15);
  t = 60_000;
  assert.equal(count("a"), 0);
});

test("the visitor's address comes from the host's proxy when there is one", () => {
  const of = (headers: Record<string, string>) => visitorAddress({ headers, socket: { remoteAddress: "10.0.0.1" } } as never);
  assert.equal(of({ "cf-connecting-ip": "1.2.3.4", "x-forwarded-for": "9.9.9.9" }), "1.2.3.4");
  assert.equal(of({ "x-forwarded-for": "5.6.7.8, 10.1.1.1" }), "5.6.7.8");
  assert.equal(of({}), "10.0.0.1");
});

test("a live site without its sign-in keys or database says what is missing", () => {
  assert.deepEqual(checkSettings({ NODE_ENV: "production", DATABASE_URL: "x", CLERK_SECRET_KEY: " " }).missing, ["CLERK_PUBLISHABLE_KEY", "CLERK_SECRET_KEY"]);
  const ready = checkSettings({ NODE_ENV: "production", DATABASE_URL: "x", CLERK_PUBLISHABLE_KEY: "pk_live_x", CLERK_SECRET_KEY: "y", CONTACT_EMAIL: "a", ADMIN_EMAILS: "a", SERVER_IPS: "1" });
  assert.deepEqual(ready, { missing: [], advice: [] });
  assert.deepEqual(checkSettings({}).missing, []);
});
