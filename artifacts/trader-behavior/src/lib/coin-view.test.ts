import { test } from "node:test";
import assert from "node:assert/strict";
import { anyHabit, habitLines, placeOf, whatWorks } from "./coin-view.ts";
import type { SourceTrade } from "./source.ts";

let id = 0;
const t = (coin: string, net: number, more: Partial<SourceTrade> = {}, hours = 2): SourceTrade => ({
  id: ++id, at: "2026-01-05T10:00:00.000Z", closedAt: new Date(Date.parse("2026-01-05T10:00:00.000Z") + hours * 3_600_000).toISOString(), day: "2026-01-05",
  symbol: `${coin}USDT`, coin, market: "futures", exchange: "binance", side: "long", gross: net + 1, fees: 1, net, habit: null, habits: [], mood: null, planFollowed: null, ...more,
});
const many = (n: number, make: (i: number) => SourceTrade) => Array.from({ length: n }, (_, i) => make(i));

test("a coin's place counts only coins with enough trades", () => {
  const all = [...many(10, () => t("BTC", 5)), ...many(12, () => t("ETH", -1)), ...many(3, () => t("SOL", 100))];
  assert.deepEqual(placeOf(all, "BTC"), { rank: 1, of: 2 });
  assert.deepEqual(placeOf(all, "ETH"), { rank: 2, of: 2 });
  assert.equal(placeOf(all, "SOL"), null);
  assert.equal(placeOf(all.filter(x => x.coin === "BTC"), "BTC"), null);
});

test("a clear difference in the average trade is named, the better side first", () => {
  const w = whatWorks([...many(20, i => t("BTC", 10 + (i % 3))), ...many(20, i => t("BTC", -10 - (i % 3), {}, 48))])!;
  assert.deepEqual([w.better, w.other, w.by, w.a.trades, w.b.trades], ["short_held", "long_held", "avg", 20, 20]);
  assert.ok(w.a.avg! > 0 && w.b.avg! < 0);
});

test("shorts that do better come out as the better side", () => {
  const w = whatWorks([...many(15, i => t("BTC", -5 - (i % 2))), ...many(15, i => t("BTC", 5 + (i % 2), { side: "short" }))])!;
  assert.deepEqual([w.better, w.other], ["short", "long"]);
});

test("nothing is claimed from few trades, from noise, or when wins and money disagree", () => {
  assert.equal(whatWorks([...many(9, () => t("BTC", 10)), ...many(30, () => t("BTC", -10, {}, 48))]), null);
  assert.equal(whatWorks(many(40, i => t("BTC", i % 2 ? 10 : -10, {}, i % 4 < 2 ? 2 : 48))), null);
  // Longs win far more often, but one large loss makes them worse on average.
  assert.equal(whatWorks([...many(30, i => t("BTC", i ? 1 : -500)), ...many(30, i => t("BTC", i % 3 ? -1 : 1, { side: "short" }))]), null);
});

test("without a closing time a trade has no holding time", () => {
  assert.equal(whatWorks([...many(20, () => t("BTC", 10, { closedAt: null })), ...many(20, () => t("BTC", -10, {}, 48))]), null);
});

test("habits are shares of the trades here and elsewhere, and a trade counts under each it shows", () => {
  const mine = [...many(10, () => t("BTC", -2, { habit: "chasing", habits: ["chasing", "late_night"] })), ...many(10, () => t("BTC", 3))];
  const others = [...many(2, () => t("ETH", 1, { habit: "chasing", habits: ["chasing"] })), ...many(38, () => t("ETH", 1))];
  const lines = habitLines(mine, others), chasing = lines.find(l => l.habit === "chasing")!;
  assert.deepEqual([chasing.here, chasing.share, chasing.elsewhere, chasing.net, chasing.way], [10, 0.5, 0.05, -20, "more"]);
  assert.equal(lines.length, 2);
  assert.deepEqual(anyHabit(mine, others), { share: 0.5, elsewhere: 0.05, way: "more" });
});

test("a habit that stays away from this coin is shown, a liquidation is no habit", () => {
  const mine = many(30, () => t("BTC", 1, { habit: "liquidated", habits: ["liquidated"] })), others = many(40, i => t("ETH", 1, i % 2 ? { habit: "busy_days", habits: ["busy_days"] } : {}));
  assert.deepEqual(habitLines(mine, others).map(l => [l.habit, l.here, l.way]), [["busy_days", 0, "less"]]);
  assert.equal(anyHabit(mine, others.slice(0, 5)).elsewhere, null);
});
