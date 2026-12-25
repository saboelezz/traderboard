import { test } from "node:test";
import assert from "node:assert/strict";
import { axis, crossFilter, heldKey, keysFor, naturalStep, pick, ranked, sums, sumsBy, valueOf, type ExploreTrade } from "./explore.ts";

let id = 0;
const t = (day: string, coin: string, net: number, more: Partial<ExploreTrade> = {}): ExploreTrade => ({
  id: ++id, at: `${day}T10:00:00.000Z`, closedAt: `${day}T10:30:00.000Z`, day, symbol: `${coin}USDT`, coin, market: "futures", exchange: "binance", side: "long",
  gross: net + 1, fees: 1, net, habit: null, mood: null, planFollowed: null, ...more,
});
const trades = [t("2026-01-05", "BTC", 10), t("2026-01-20", "BTC", -5, { side: "short", habit: "late_night" }), t("2026-02-03", "ETH", 7), t("2026-02-04", "ETH", -9, { habit: "chasing" })];
const keys = keysFor("month");

test("a click filters every other part, and the clicked part keeps all its choices", () => {
  const { chosen, seen } = crossFilter(trades, { coin: ["BTC"] }, keys);
  assert.deepEqual(chosen.map(x => x.net), [10, -5]);
  assert.deepEqual([...sumsBy(seen.coin, keys.coin).keys()], ["BTC", "ETH"]);
  assert.deepEqual([...sumsBy(seen.time, keys.time).keys()], ["2026-01-01"]);
});

test("picks in two parts must both hold, and each part shows the other's result", () => {
  const { chosen, seen } = crossFilter(trades, { coin: ["BTC"], habit: ["late_night", "chasing"] }, keys);
  assert.deepEqual(chosen.map(x => x.net), [-5]);
  assert.deepEqual(seen.coin.map(x => x.net), [-5, -9]);
  assert.deepEqual(seen.habit.map(x => x.net), [10, -5]);
  assert.equal(seen.side.length, 1);
});

test("nothing picked shows everything, and the sums add up", () => {
  const { chosen } = crossFilter(trades, {}, keys), s = sums(chosen);
  assert.deepEqual([s.net, s.trades, s.wins, s.fees, s.winRate, s.avg, s.habitNet, s.habitTrades], [3, 4, 2, 4, 0.5, 0.75, -14, 2]);
  assert.equal([...sumsBy(chosen, keys.time).values()].reduce((a, x) => a + x.net, 0), s.net);
  assert.equal(valueOf(s, "fees"), -4);
  assert.equal(valueOf(sums([]), "net"), null);
});

test("clicking picks, clicking again lets go, Ctrl adds and takes out", () => {
  const one = pick({}, "coin", ["BTC"], false);
  assert.deepEqual(one, { coin: ["BTC"] });
  assert.deepEqual(pick(one, "coin", ["BTC"], false), {});
  assert.deepEqual(pick(one, "coin", ["ETH"], false), { coin: ["ETH"] });
  const two = pick(one, "coin", ["ETH"], true);
  assert.deepEqual(two, { coin: ["BTC", "ETH"] });
  assert.deepEqual(pick(two, "coin", ["BTC"], true), { coin: ["ETH"] });
  assert.deepEqual(pick(one, "time", ["a", "b"], false), { coin: ["BTC"], time: ["a", "b"] });
});

test("a short list runs from best to worst, a long one starts with what matters most", () => {
  const by = sumsBy([t("2026-01-01", "A", 5), t("2026-01-01", "B", -50), t("2026-01-01", "C", 20), t("2026-01-02", "C", -1)], keys.coin);
  assert.deepEqual(ranked(["A", "B", "C", "gone"], by, "net", false), ["C", "A", "B", "gone"]);
  assert.deepEqual(ranked(["A", "B", "C"], by, "net", true), ["B", "C", "A"]);
  assert.deepEqual(ranked(["A", "B", "C"], by, "winRate", true), ["C", "A", "B"]);
  assert.deepEqual(ranked(["A", "B", "C"], by, "fees", false), ["C", "A", "B"]);
});

test("time held, steps and the axis", () => {
  assert.equal(heldKey(trades[0]), "hour");
  assert.equal(heldKey({ at: "2026-01-01T00:00:00Z", closedAt: "2026-01-08T00:00:00Z" }), "longer");
  assert.equal(naturalStep("2026-01-01", "2026-01-31"), "day");
  assert.equal(naturalStep("2025-01-01", "2026-01-01"), "month");
  assert.equal(naturalStep("2019-01-01", "2026-01-01"), "quarter");
  const a = axis([null, -10, 5]);
  assert.ok(a.low < -10 && a.high > 5);
  assert.deepEqual(axis([null]), { low: 0, high: 1.04 });
});
