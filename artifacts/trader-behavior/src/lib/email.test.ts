import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { isEmail } from "./email.ts";

test("an address that no answer can reach is noticed before the message leaves", () => {
  for (const fine of ["a@b.co", "sara.a+tb@example.com", "x_1@mail.example.co.uk", "o'neil@example.xn--p1ai"]) assert.ok(isEmail(fine), fine);
  for (const not of ["", "sara", "sara@", "sara@example", "@example.com", "a b@example.com", "a..b@example.com", "a@example.com, b@example.com", "a@example.com\nBcc: c@example.com", "سارة@example.com", `${"x".repeat(250)}@a.io`]) assert.ok(!isEmail(not), not);
});

test("an address left on a counted page stays out of the recording of the visit", () => {
  const code = readFileSync(new URL("../components/Subscribe.tsx", import.meta.url), "utf8"), drawn = code.slice(code.indexOf("export default function Subscribe"));
  // Everything it draws, before and after sending, is inside the one box that the recorder leaves out.
  assert.equal(drawn.split(/\breturn \(/).length, 2);
  assert.match(drawn, /return \(\s*<div className="rr-block /);
});
