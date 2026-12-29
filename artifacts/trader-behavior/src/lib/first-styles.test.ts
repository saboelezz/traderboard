import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// The sign-in form lost its look on 29 December 2026: its styles arrive before index.css, so index.html has to say the order first.
test("index.html gives the style layers in the order of index.css", () => {
  const order = (file: string) => /@layer ([\w, ]+);/.exec(readFileSync(new URL(file, import.meta.url), "utf8"))?.[1];
  assert.equal(order("../../index.html"), `properties, ${order("../index.css")}`);
});
