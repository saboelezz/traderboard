import { test } from "node:test";
import assert from "node:assert/strict";
import { holdText, nearest, pastText, RULE, RULES, ruleText, STRATEGIES, type RuleId } from "./strategies.ts";
import library from "../../../api-server/src/lib/research-library.json" with { type: "json" };

test("every strategy starts with rules that can be chosen, and has works behind it", () => {
  assert.equal(new Set(STRATEGIES.map(s => s.id)).size, STRATEGIES.length);
  for (const s of STRATEGIES) {
    for (const [id, n] of Object.entries(s.rules)) assert.ok(RULE[id as RuleId].choices?.includes(n) ?? n === 1, `${s.id}: ${id}`);
    assert.ok(library.items.filter(i => (i as { strategies?: string[] }).strategies?.includes(s.id)).length >= 3, s.id);
  }
});

test("every rule starts with one of its choices, and its study is in the library with what it found", () => {
  for (const r of RULES) {
    assert.ok(r.choices?.includes(r.start) ?? r.start === 1, r.id);
    if (r.source) assert.ok(library.items.find(i => i.id === r.source)?.found, r.id);
    assert.doesNotMatch(ruleText(r.id, r.start) + r.past(3), /[{}[\]]/);
  }
});

test("times read as anyone would say them", () => {
  assert.deepEqual([0.001, 0.5, 1, 12, 47, 48, 336, 8760, 17520].map(holdText), ["1 minute", "30 minutes", "1 hour", "12 hours", "47 hours", "2 days", "14 days", "1 year", "2 years"]);
  assert.equal(pastText({ max_loss: 3.14159, wait_after_loss: 0.2 }), "3.1% against you, 1 min after a loss");
});

test("the nearest strategy follows how long trades are kept", () => {
  assert.deepEqual([null, 0, 0.05, 1.3, 30, 100, 5000, 50_000].map(nearest), [null, null, "scalp", "day", "reversion", "reversion", "trend", "dca"]);
});
