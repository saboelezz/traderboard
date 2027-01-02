import { test } from "node:test";
import assert from "node:assert/strict";
import { goneOf, leavingOf, waysOut, type Reading } from "./left-coins.ts";

const open = (key: string, coin: string, size: number, openedAt: number) => ({ key, coin, size, openedAt });
const reading = (account: string, coins: Record<string, number>, more: Partial<Reading> = {}): Reading => ({ account, readAt: 100, total: 50, unpriced: [], coins: Object.entries(coins).map(([coin, amount]) => ({ coin, amount })), ...more });
const flow = (wallet: string, at: number, amount: number, price: number | null = 2, kind = wallet === "account" ? (amount < 0 ? "withdrawal" : "deposit") : "transfer", via = wallet === "account" ? "crypto" : "TRANSFER") =>
  ({ wallet, at: new Date(at), amount, usd: price === null ? null : amount * price, kind, via }) as Parameters<typeof waysOut>[0][number];

test("a coin is gone when no wallet holds it, and only when that can be told", () => {
  const ada = [open("old", "ADA", 100, 1), open("new", "ADA", 40, 50)], keys = (...r: Reading[]) => goneOf(ada, r).map(t => t.key);
  assert.deepEqual(keys(reading("spot", { USDT: 5 })).sort(), ["new", "old"]);
  assert.deepEqual(keys(reading("spot", { ADA: 20 }), reading("Earn", { LDADA: 20 })), ["old"], "what was bought last is still there");
  assert.deepEqual(keys(reading("spot", { USDT: 5 }), reading("COIN-M Futures", { ADA: 140 })), [], "collateral is still theirs");
  assert.deepEqual(keys(reading("futures", {})), [], "a key for futures never saw the coins");
  assert.deepEqual(keys(reading("spot", { USDT: 5 }, { unpriced: ["ADA"] })), []);
  assert.deepEqual(keys(reading("spot", { USDT: 5 }), reading("Funding", {})), [], "money is there, but not which coins");
  assert.deepEqual(goneOf([open("just now", "ADA", 1, 100)], [reading("spot", {})]), []);
});

test("coins that moved to futures and did not come back end there, at the price of then", () => {
  const ways = waysOut([flow("coinm", 10, 60, 2), flow("coinm", 20, 60, 3), flow("coinm", 30, -20), flow("coinm", 40, 9, 3, "funding"), flow("coinm", 41, 9, 3, "transfer", "COIN_SWAP_DEPOSIT"), flow("usdm", 42, 5, 3, "transfer", "CROSS_COLLATERAL_TRANSFER")]);
  assert.deepEqual(ways.map(w => [w.at, w.amount, w.to]), [[10, 60, "futures"], [20, 40, "futures"]]);
  assert.deepEqual(leavingOf([open("a", "ADA", 100, 1)], ways), [{ key: "a", at: 20, price: 2.4, to: "futures" }]);
  // Two purchases: the older one left first, and what an earlier look found is not used twice.
  assert.deepEqual(leavingOf([open("b", "ADA", 40, 5), open("a", "ADA", 60, 1)], ways).map(l => [l.key, l.at, l.price]), [["a", 10, 2], ["b", 20, 3]]);
  assert.deepEqual(leavingOf([open("b", "ADA", 40, 5)], ways, [{ at: 10, quantity: 60 }]).map(l => l.at), [20]);
  assert.deepEqual(leavingOf([open("b", "ADA", 100, 5)], ways, [{ at: 10, quantity: 60 }]), []);
});

test("the customer is asked when it isn't known where the coins went", () => {
  const a = [open("a", "ADA", 100, 15)];
  assert.deepEqual(leavingOf(a, waysOut([])), []);
  assert.deepEqual(leavingOf(a, waysOut([flow("coinm", 10, 100)])), [], "before it was bought");
  assert.deepEqual(leavingOf(a, waysOut([flow("coinm", 20, 80)])), [], "a fifth of it has no trace");
  assert.deepEqual(leavingOf(a, waysOut([flow("coinm", 20, 100, null)])), [], "no price");
  assert.deepEqual(leavingOf(a, waysOut([flow("account", 20, -100)])), [], "an address can be their own");
  assert.equal(leavingOf(a, waysOut([flow("account", 20, -100, 2, "withdrawal", "pay")]))[0].to, "sent");
  assert.deepEqual(leavingOf(a, waysOut([flow("account", 20, -100, 2, "withdrawal", "pay"), flow("account", 25, 100)])), [], "it came back");
  const sale = { fill: { executedAt: new Date(20), price: 4 }, quantity: 99.9 } as Parameters<typeof waysOut>[1] extends (infer T)[] | undefined ? T : never;
  assert.deepEqual(leavingOf(a, waysOut([], [sale])), [{ key: "a", at: 20, price: 4, to: "sold" }]);
});
