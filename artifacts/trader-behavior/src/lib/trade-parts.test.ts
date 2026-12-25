import { test } from "node:test";
import assert from "node:assert/strict";
import { costOf, kindOf, type OneTrade } from "./trade-parts.ts";

const fill = (at: number, side: string, quantity: number, price: number, fee: number) => ({ at, side, quantity, price, fee, closes: false });
const trade = (more: Partial<OneTrade> = {}): OneTrade => ({ long: true, size: 1, entry: 100, exit: 110, openAt: 0, closeAt: 100_000, fees: 0.3, liquidated: false, inverse: false, ...more });
const near = (a: number | null | undefined, b: number) => assert.ok(a != null && Math.abs(a - b) < 1e-9, `${a} is not ${b}`);

test("pieces filled at the same moment are one opening, and the fees add up to the trade's", () => {
  const c = costOf(trade(), [fill(0, "buy", 0.3, 100, 0.03), fill(0, "buy", 0.2, 100, 0.02), fill(50_000, "buy", 0.5, 100, 0.05), fill(100_000, "sell", 1, 110, 0.2)]);
  assert.deepEqual(c.parts.map(p => [p.opens, p.fills]), [[true, 2], [true, 1], [false, 1]]);
  near(c.parts[0].amount, 50); near(c.opening!.fee, 0.1); near(c.closing!.fee, 0.2); near(c.closing!.amount, 110);
  assert.deepEqual([c.liquidation, c.other, c.shared], [0, 0, false]);
});

test("what a liquidation took stands apart from the orders", () => {
  const c = costOf(trade({ long: false, liquidated: true, fees: 5 }), [fill(0, "sell", 1, 100, 0.1), fill(100_000, "buy", 1, 110, 0)]);
  near(c.liquidation, 4.9); assert.equal(c.closing!.fee, 0);
});

test("an order shared with another trade counts only for this trade's share", () => {
  const buys = [fill(0, "buy", 10, 100, 1), fill(100_000, "sell", 4, 110, 0.4)];
  const sold = costOf(trade({ size: 4, fees: 0.8 }), buys), kept = costOf(trade({ size: 6, closeAt: null, exit: null, fees: 0.6 }), buys);
  near(sold.opening!.fee, 0.4); near(sold.opening!.quantity, 4); near(sold.closing!.fee, 0.4);
  near(kept.opening!.fee, 0.6); assert.equal(kept.closing, null); assert.ok(sold.shared && kept.shared);
});

test("contracts settled in the coin close as many dollars as they opened", () => {
  const c = costOf(trade({ inverse: true, size: 2, entry: 100, exit: 80, fees: 0.4 }), [fill(0, "buy", 2, 100, 0.2), fill(100_000, "sell", 2.5, 80, 0.2)]);
  near(c.opening!.amount, 200); near(c.closing!.amount, 200); assert.equal(c.shared, false);
});

test("without its orders a trade is one opening and one closing with no fee of their own", () => {
  const c = costOf(trade(), []);
  assert.deepEqual(c.parts.map(p => [p.opens, p.amount, p.fee]), [[true, 100, null], [false, 110, null]]);
  assert.equal(costOf(trade({ closeAt: null, exit: null }), []).parts.length, 1);
});

test("each order says whether it was a maker or a taker, by the rate it paid", () => {
  const c = costOf({ ...trade({ fees: 0.07 }), market: "futures", symbol: "BTCUSDT" }, [fill(0, "buy", 0.5, 100, 0.01), fill(50_000, "sell", 0.5, 100, 0.025)]);
  assert.deepEqual(c.parts.map(p => p.kind), ["maker", "taker"]);
  assert.deepEqual([kindOf("spot", "BTCUSDT", 100, 0.1), kindOf("futures", "BTCBUSD", 100, -0.01), kindOf("futures", "BTCBUSD", 100, 0.0207)], [null, "rebate", "taker"]);
});
