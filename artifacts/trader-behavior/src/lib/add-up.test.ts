import { test } from "node:test";
import assert from "node:assert/strict";
import { addUp, fit, type Line } from "./add-up.ts";

test("parts are rounded to come to their whole, the nearest ones first", () => {
  assert.deepEqual(fit([10.4, 10.4, 10.3], 31), [11, 10, 10]);
  assert.deepEqual(fit([2.6, -1.4, -0.7], 1), [3, -1, -1]);
  assert.deepEqual(fit([-0.4, 5], 5), [0, 5]);
  // What is not made of these parts is not forced to be.
  assert.deepEqual(fit([10, 10], 1_000_000), [10, 10]);
});

interface C { month: string; n: Record<string, number | null> }
/** Months with awkward cents, drawn the same way every time. */
function made(seed: number): C[] {
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5) * 4000, months: C[] = [];
  let end = Math.abs(rnd()) * 3;
  for (let i = 0; i < 6; i++) {
    const n: Record<string, number> = { start: end, joined: i === 2 ? 77.5 : 0, in: Math.abs(rnd()), out: -Math.abs(rnd()), won: Math.abs(rnd()), lost: -Math.abs(rnd()), fees: -Math.abs(rnd()) / 20, market: rnd(), cost: -12.49 };
    n.btc = n.won * 0.37; n.eth = n.won - n.btc;
    n.net = n.in + n.out; n.pnl = n.won + n.lost + n.fees; n.gross = n.won + n.lost; n.change = n.net + n.pnl + n.market; n.end = end = n.start + n.joined + n.change; n.left = n.pnl + n.cost;
    n.a = end * 0.613; n.b = end - n.a;
    months.push({ month: `m${i}`, n });
  }
  const all: Record<string, number> = {};
  for (const k of Object.keys(months[0].n)) all[k] = k === "start" ? months[0].n.start! : ["end", "a", "b"].includes(k) ? months[5].n[k]! : months.reduce((x, c) => x + c.n[k]!, 0);
  return [...months, { month: "total", n: all }];
}
const line = (key: string, more: Partial<Line<C>> = {}): Line<C> => ({ key, whole: true, amount: c => c.n[key], ...more });
const ROWS: Line<C>[] = [
  line("start", { level: true, firm: true }), line("joined"), line("in"), line("out"), line("net", { sum: ["in", "out"], firm: true }),
  line("won"), { key: "byCoin", of: "won", group: true }, line("btc", { of: "byCoin" }), line("eth", { of: "byCoin" }), line("lost"), line("gross", { adds: ["won", "lost"] }), line("fees"),
  line("pnl", { sum: ["won", "lost", "fees"], firm: true }), line("sofar", { runs: "pnl", amount: () => 0 }), line("market"), line("change", { sum: ["net", "pnl", "market"] }),
  line("end", { sum: ["start", "joined", "change"], level: true }), line("a", { of: "end", level: true }), line("b", { of: "end", level: true }),
  line("cost"), line("left", { adds: ["pnl", "cost"] }),
];

test("every column and every row adds up as it is shown", () => {
  for (const dec of [0, 2]) for (let seed = 1; seed < 200; seed++) {
    const columns = made(seed), f = addUp(ROWS, columns, dec), at = new Map(ROWS.map(r => [r.key, r])), v = (k: string, c: C) => Math.round(f(at.get(k)!, c)! * 10 ** dec), months = columns.slice(0, -1), all = columns[6];
    for (const c of columns) {
      assert.equal(v("in", c) + v("out", c), v("net", c));
      assert.equal(v("won", c) + v("lost", c), v("gross", c));
      assert.equal(v("gross", c) + v("fees", c), v("pnl", c));
      assert.equal(v("btc", c) + v("eth", c), v("won", c));
      assert.equal(v("net", c) + v("pnl", c) + v("market", c), v("change", c));
      assert.equal(v("start", c) + v("joined", c) + v("change", c), v("end", c), `${seed} ${c.month}`);
      assert.equal(v("a", c) + v("b", c), v("end", c));
      assert.equal(v("pnl", c) + v("cost", c), v("left", c));
    }
    for (const k of ["in", "out", "net", "won", "btc", "lost", "gross", "fees", "pnl", "market", "change", "cost", "left"]) assert.equal(months.reduce((a, c) => a + v(k, c), 0), v(k, all), k);
    assert.equal(v("sofar", months[5]), v("pnl", all));
    months.forEach((c, i) => { assert.equal(v("pnl", c), Math.round(c.n.pnl! * 10 ** dec)); if (i) assert.equal(v("start", c), v("end", months[i - 1])); });
    // Nothing moves further than its neighbours make it.
    for (const c of months) for (const k of ["in", "out", "won", "lost", "fees", "a", "b"]) assert.ok(Math.abs(v(k, c) - c.n[k]! * 10 ** dec) < 2, `${seed} ${k}`);
  }
});

test("what is not known stays empty, and the rest keeps its own number", () => {
  const [a, b] = made(5), old: C = { ...a, n: { ...a.n, start: null, joined: null, market: null, change: null } }, f = addUp([...ROWS, { key: "count", value: () => 1.5 }], [old, b], 0), at = (k: string) => ROWS.find(r => r.key === k)!;
  assert.deepEqual(["start", "joined", "market", "change"].map(k => f(at(k), old)), [null, null, null, null]);
  assert.equal(f(at("pnl"), old), Math.round(old.n.pnl!));
  assert.equal(f(at("end"), old), Math.round(old.n.end!));
  assert.equal(f({ key: "count", value: () => 1.5 }, old), 1.5);
});
