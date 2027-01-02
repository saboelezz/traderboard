import { test } from "node:test";
import assert from "node:assert/strict";
import { bitgetAccess, bitgetFills, bitgetSide, okxAccess } from "./exchange-okx-bitget.ts";
import { okxRecent } from "./okx.ts";

const reply = (body: unknown) => new Response(JSON.stringify(body), { status: 200 });

test("only read-only OKX and Bitget keys pass", () => {
  assert.equal(okxAccess("read_only").readOnly, true);
  assert.equal(okxAccess("read_only,trade").readOnly, false);
  assert.equal(okxAccess("").readOnly, false);
  assert.equal(bitgetAccess(["readonly", "spotr"]).readOnly, true);
  assert.equal(bitgetAccess(["spotr", "spotw"]).readOnly, false);
  assert.equal(bitgetAccess(["withdraw"]).readOnly, false);
});

const now = Date.UTC(2026, 11, 20), key = { apiKey: "k", apiSecret: "s", passphrase: "p" };
const bitget = { exchange: "bitget" as const, ...key, since: new Date(now - 86_400_000), until: new Date(now), symbols: [] };

test("Bitget futures: sizes, fees, closes, forced closes and the leverage of each order", async () => {
  const row = (tradeId: string, side: string, tradeSide: string, totalFee = "-0.9") => ({ tradeId, orderId: "o" + tradeId, symbol: "ETHUSDT", cTime: String(now - 1000), side, tradeSide, posMode: "hedge_mode", baseVolume: "0.5", price: "3500", profit: "12", feeDetail: [{ feeCoin: "USDT", totalFee }] });
  const fake = async (url: string) => new URL(url).pathname.endsWith("orders-history")
    ? reply({ code: "00000", data: { entrustedList: [{ orderId: "o9", leverage: "20" }], endId: "1" } })
    : reply({ code: "00000", data: { fillList: [row("9", "buy", "close"), row("8", "sell", "burst_close_short", "0.1")] } });
  const { rows, forced } = await bitgetFills({ ...bitget, market: "futures" }, fake as typeof fetch, now);
  assert.deepEqual(rows.map(r => [r.side, r.positionSide, r.closes, r.quantity, r.fee, r.pnl, r.leverage]), [["sell", "long", true, 0.5, 0.9, 12, 20], ["buy", "short", true, 0.5, -0.1, 12, undefined]]);
  assert.deepEqual(forced.map(f => [f.id, f.adl]), [["8", false]]);
});

test("Bitget writes the side of the position when long and short are held at once, and the side of the order otherwise", () => {
  const of = (side: string, tradeSide: string, posMode = "hedge_mode") => Object.values(bitgetSide({ side, tradeSide, posMode })).join();
  assert.deepEqual([of("buy", "open"), of("buy", "close"), of("sell", "open"), of("sell", "close")], ["buy,long,false", "sell,long,true", "sell,short,false", "buy,short,true"]);
  assert.deepEqual([of("sell", "sell_single", "one_way_mode"), of("buy", "dte_sys_adl_buy_in_single_side_mode", "one_way_mode")], ["sell,,false", "buy,,false"]);
});

test("Bitget spot: every pair at once, and a hiccup or a busy answer is asked again", async () => {
  const answers = [() => new Response("", { status: 503 }), () => reply({ code: "429" }), () => reply({ code: "00000", data: [{ tradeId: "1", symbol: "PEPEUSDT", cTime: String(now - 1000), side: "buy", size: "10", priceAvg: "2", feeDetail: { feeCoin: "PEPE", totalFee: "-0.01" } }] })];
  const { rows } = await bitgetFills({ ...bitget, market: "spot" }, (async (url: string) => { assert.equal(new URL(url).searchParams.has("symbol"), false); return answers.shift()!(); }) as typeof fetch, now);
  assert.deepEqual(rows.map(r => [r.symbol, r.side, r.fee, r.positionSide]), [["PEPEUSDT", "buy", 0.01, ""]]);
});

test("OKX futures: the leverage comes from the order, and trades stay when it can't be read", async () => {
  const fake = (orders: () => Response) => (async (url: string) => {
    const u = new URL(url), swap = u.searchParams.get("instType") === "SWAP";
    if (u.pathname.endsWith("instruments")) return reply({ code: "0", data: swap ? [{ instId: "ETH-USDT-SWAP", ctVal: "0.1", ctMult: "1", ctType: "linear" }] : [] });
    if (u.pathname.endsWith("orders-history-archive")) return orders();
    return reply({ code: "0", data: swap ? [{ instId: "ETH-USDT-SWAP", ordId: "7", billId: "1", subType: "1", ts: String(now), fillSz: "5", fillPx: "3000", side: "buy", posSide: "net", fee: "-0.5", feeCcy: "USDT", fillPnl: "0" }] : [] });
  }) as typeof fetch;
  const read = async (orders: () => Response) => (await okxRecent(key, "futures", now - 86_400_000, now, fake(orders))).rows.map(r => [r.quantity, r.leverage]);
  assert.deepEqual(await read(() => reply({ code: "0", data: [{ ordId: "7", lever: "10" }] })), [[0.5, 10]]);
  assert.deepEqual(await read(() => reply({ code: "51000", msg: "no" })), [[0.5, undefined]]);
});

