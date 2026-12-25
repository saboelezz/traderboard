import assert from "node:assert/strict";
import { test } from "node:test";
import { byDay, ends, groupTrades, tagging, type ListedTrade } from "./trade-groups.ts";

const trade = (id: number, netPnl: number | null, more: Partial<ListedTrade> = {}): ListedTrade =>
  ({ id, asset: "BTC", symbol: "BTCUSDT", direction: "long", leverage: 1, isOpen: netPnl == null, day: "2026-12-23", netPnl, durationMinutes: 30, tags: [], ...more });
const list = [trade(1, 100, { tags: ["Plan"] }), trade(2, -40, { asset: "ETH", direction: "sell", leverage: 5, durationMinutes: 60, tags: ["FOMO", "Plan"] }),
  trade(3, 10, { asset: "ETH", leverage: 21, durationMinutes: 20_000, day: "2026-12-20" }), trade(4, null, { day: "2026-12-19" })];

test("groups hold finished trades only", () => {
  assert.deepEqual(groupTrades(list, "coin"), [{ key: "BTC", n: 1, wins: 1, net: 100 }, { key: "ETH", n: 2, wins: 1, net: -30 }]);
  assert.deepEqual(groupTrades(list, "side").map(g => [g.key, g.net]), [["long", 110], ["short", -40]]);
});

test("times and leverage keep their own order", () => {
  assert.deepEqual(groupTrades(list, "held").map(g => g.key), ["hour", "day", "longer"]);
  assert.deepEqual(groupTrades(list, "leverage").map(g => g.key), ["1", "2-5", "20+"]);
  assert.deepEqual(groupTrades(list, "weekday").map(g => g.key), ["0", "3"]);
});

test("a day counts its open trades but not their result", () => {
  const days = byDay(list);
  assert.deepEqual(days.get("2026-12-23"), { n: 2, net: 60 });
  assert.deepEqual(days.get("2026-12-19"), { n: 1, net: null });
});

test("the best, the toughest, and the best few beside the others", () => {
  const e = ends(list, 1);
  assert.deepEqual([e.best?.id, e.toughest?.id, e.top, e.rest, e.others], [1, 2, 100, -30, 2]);
  assert.deepEqual([ends([trade(1, 5)]).toughest, ends([]).best], [null, null]);
});

test("tags: how often, by week from Sunday, and the most used", () => {
  const g = tagging(list);
  assert.equal(g.tagged, 2);
  assert.deepEqual(g.weeks, [{ week: "2026-12-13", n: 1, tagged: 0 }, { week: "2026-12-20", n: 3, tagged: 2 }]);
  assert.deepEqual(g.top, [{ tag: "Plan", n: 2, net: 60 }, { tag: "FOMO", n: 1, net: -40 }]);
});
