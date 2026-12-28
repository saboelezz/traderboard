import { test } from "node:test";
import assert from "node:assert/strict";
import { STREAMS, libraryStats, type LibraryItem } from "./research-library.ts";
import data from "./research-library.json" with { type: "json" };

const item = (over: Partial<LibraryItem>): LibraryItem => ({
  id: Math.random().toString(36), doi: null, title: "t", authors: [], more: false, year: 2001, venue: null,
  kind: "study", cited: 0, stream: "biases", topic: "x", market: "stocks", core: false, ...over,
});

test("counts add up across streams, kinds and decades", () => {
  const s = libraryStats({ built: "2026-12-21", source: "test", items: [
    item({ stream: "biases", topic: "a", year: 1998 }), item({ stream: "emotions", core: true, year: 2005 }),
    item({ stream: "fixes", kind: "book", doi: "https://doi.org/x", market: "crypto", year: 2019 }),
  ] });
  assert.equal(s.total, 3);
  assert.equal(s.streams.reduce((a, b) => a + b.n, 0), 3);
  assert.deepEqual(s.decades.map(d => d.key), [1990, 2000, 2010]);
  assert.equal(s.core, 1);
  assert.equal(s.withDoi, 1);
  assert.equal(s.crypto, 1);
});

test("the shipped library is well formed: unique ids, known streams, a link or a core finding for each", () => {
  const items = (data as { items: LibraryItem[] }).items;
  assert.ok(items.length > 0);
  assert.equal(new Set(items.map(i => i.id)).size, items.length);
  for (const i of items) {
    assert.ok(STREAMS.includes(i.stream), i.id);
    assert.ok(i.title.length > 0, i.id);
    assert.ok(i.doi?.startsWith("https://doi.org/") || (i.core && i.found), i.id);
  }
});

test("every strategy rests on at least one book and one study that we summed up", () => {
  const items = (data as { items: LibraryItem[] }).items;
  for (const s of ["trend", "breakout", "momentum", "swing", "reversion", "day", "scalp", "hold", "dca", "own"]) {
    const mine = items.filter(i => i.strategies?.includes(s) && i.found);
    assert.ok(mine.some(i => i.kind === "book") && mine.some(i => i.kind !== "book"), s);
    for (const i of mine) assert.match(i.doi ?? i.url ?? "", /^https:\/\/(doi\.org|openlibrary\.org\/works)\//, i.id);
  }
});
