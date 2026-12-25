import { test } from "node:test";
import assert from "node:assert/strict";
import { applyFlows } from "./trade-flows.ts";
import { capitalFlows, fetchCapital, fetchForced, ledgerFlows, ledgerKind, readLedger } from "./binance-money.ts";
import { buildRoundTrips, type Fill, type TradeDraft } from "./round-trips.ts";

const at = (s: string) => new Date(`2026-03-01T${s}Z`);
const draft = (symbol: string, open: string, close: string | null, size = 1): TradeDraft => ({
  key: symbol + open, timestamp: at(open), closedAt: close ? at(close) : null, exchange: "binance", instrumentType: "futures", asset: "BTC", symbol, direction: "buy",
  positionSize: size, entryPrice: 100, exitPrice: close ? 110 : null, fees: 1, realizedPnl: close ? 10 : null, leverage: 1, marginUsed: null, remarks: null, isOpen: !close,
});
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const fake = (f: (u: URL) => Response) => (async (url: string | URL) => f(new URL(url))) as unknown as typeof fetch;
const k = { apiKey: "k", apiSecret: "s" };

test("funding goes to the trade that was open, shared by size, and into its result", () => {
  const a = draft("BTCUSDT", "00:00:00", "10:00:00"), b = draft("BTCUSDT", "07:00:00", null, 3), c = draft("ETHUSDT", "00:00:00", "10:00:00");
  applyFlows([a, b, c], [
    { at: at("04:00:00"), kind: "funding", usd: -2, symbol: "BTCUSDT" }, { at: at("08:00:00"), kind: "funding", usd: 4, symbol: "BTCUSDT" },
    { at: at("12:00:00"), kind: "funding", usd: null, symbol: "BTCUSDT" }, { at: at("12:00:00"), kind: "funding", usd: -9, symbol: "ETHUSDT" },
  ]);
  assert.deepEqual([a.funding, a.realizedPnl, b.funding, b.realizedPnl, c.funding, c.realizedPnl], [-1, 9, 3, null, 0, 10]);
});

test("a liquidation marks the trade that ended then, not the next one, and its cost is a fee", () => {
  const first = draft("BTCUSDT", "00:00:00", "05:00:00"), next = draft("BTCUSDT", "05:00:20", "09:00:00");
  applyFlows([first, next], [{ at: at("05:00:25"), kind: "liquidation_fee", usd: -3, symbol: "BTCUSDT" }, { at: at("05:00:01"), kind: "liquidation", usd: null, symbol: "BTCUSDT" }]);
  assert.deepEqual([first.liquidated, first.fees, next.liquidated, next.fees], [true, 4, false, 1]);
});

test("the futures ledger: fees and results are left to the trades, and the file and the live answer give one key", async () => {
  assert.deepEqual(["FUNDING_FEE", "Funding Fee", "INSURANCE_CLEAR", "COMMISSION", "REALIZED_PNL", "Realized PnL", "TRANSFER", "COIN_SWAP_DEPOSIT", "REFERRAL_KICKBACK", "COMMISSION_REBATE"].map(ledgerKind),
    ["funding", "funding", "liquidation_fee", null, null, null, "transfer", "transfer", "other", "other"]);
  const file = readLedger("Date(UTC),Type,Amount,Asset,Symbol\n2026-03-01 08:00:00,FUNDING_FEE,-0.50000000,USDT,BTCUSDT\n2026-03-01 08:00:01,COMMISSION,-1,USDT,BTCUSDT\n");
  const none = fake(() => json({}));
  const [a, ...rest] = await ledgerFlows("usdm", file.rows, none);
  const [b] = await ledgerFlows("usdm", [{ type: "FUNDING_FEE", time: +at("08:00:00") + 300, coin: "USDT", amount: -0.5, symbol: "BTCUSDT" }], none);
  assert.equal(rest.length, 0);
  assert.equal(a.key, b.key);
  assert.deepEqual([a.kind, a.usd, a.symbol], ["funding", -0.5, "BTCUSDT"]);
});

test("forced closes: orders that did nothing are skipped, and auto-deleveraging is not a liquidation", async () => {
  const list = await fetchForced("usdm", 0, 1000, k, fake(() => json([
    { symbol: "BTCUSDT", orderId: 1, executedQty: "0.1", updateTime: 5, clientOrderId: "autoclose-1" },
    { symbol: "BTCUSDT", orderId: 2, executedQty: "0", updateTime: 5, clientOrderId: "autoclose-2" }, { symbol: "BTCUSDT", orderId: 3, executedQty: "1", updateTime: 6, clientOrderId: "adl_autoclose" },
    { symbol: "BTCUSD_PERP", orderId: 4, executedQty: "7", updateTime: 7, clientOrderId: "autoclose-3" }])));
  assert.deepEqual(list.map(f => [f.time, f.adl]), [[5, false], [6, true]]);
});

test("money in and out: only what was completed, from every list, and one refused list stops nothing", async () => {
  const now = Date.parse("2026-03-10T00:00:00Z"), t = now - 86_400_000;
  const { rows, refused } = await fetchCapital(now - 5 * 86_400_000, now, k, fake(u => {
    const p = u.pathname, q = u.searchParams;
    if (p.endsWith("/hisrec")) return json([{ id: "1", status: 1, insertTime: t, coin: "USDT", amount: "100" }, { id: "2", status: 0, insertTime: t, coin: "USDT", amount: "900" }]);
    if (p.endsWith("/withdraw/history")) return json([{ id: "3", status: 6, applyTime: "2026-03-09 00:00:00", coin: "USDT", amount: "49", transactionFee: "1" }]);
    if (p.endsWith("/fiat/orders")) return json({ data: q.get("transactionType") === "0" ? [{ orderNo: "4", status: "Successful", createTime: t, fiatCurrency: "SAR", amount: "375" }] : [], success: true });
    if (p.endsWith("/fiat/payments")) return json({ data: [{ orderNo: "5", status: "Completed", paymentMethod: "Cash Balance", createTime: t, cryptoCurrency: "USDT", obtainAmount: "99" }], success: true });
    if (p.includes("/c2c/")) return json({ data: q.get("tradeType") === "BUY" ? [{ orderNumber: "6", orderStatus: "COMPLETED", createTime: t, asset: "USDT", amount: "20" }, { orderNumber: "7", orderStatus: "CANCELLED", createTime: t, asset: "USDT", amount: "70" }] : [] });
    return json({ code: -1002, msg: "not allowed" }, 401);
  }), now);
  assert.deepEqual(refused, ["pay"]);
  const flows = await capitalFlows(rows, fake(() => json({})));
  assert.deepEqual(flows.map(f => [f.key, f.kind, Math.round(f.usd!)]), [["dep:1", "deposit", 100], ["wd:3", "withdrawal", -50], ["fiat:4", "deposit", 100], ["p2p:6", "deposit", 20]]);
  await assert.rejects(fetchCapital(now - 1000, now, k, fake(() => json(null, 429)), now)); // too fast: try again later
});

test("Binance Pay: a stretch with a hundred entries is asked again in halves", async () => {
  const now = Date.parse("2026-03-10T00:00:00Z"), all = Array.from({ length: 230 }, (_, i) => ({ transactionId: "p" + i, transactionTime: now - i * 3_600_000 - 1, currency: "USDT", amount: "-1" }));
  const { rows } = await fetchCapital(now - 60 * 86_400_000, now, k, fake(u => {
    if (!u.pathname.endsWith("/pay/transactions")) return json(u.pathname.includes("/capital/") ? [] : { data: [], success: true });
    const from = Number(u.searchParams.get("startTime")), to = Number(u.searchParams.get("endTime"));
    return json({ data: all.filter(x => x.transactionTime >= from && x.transactionTime <= to).slice(0, 100), success: true });
  }), now);
  assert.equal(new Set(rows.map(r => r.id)).size, 230);
  assert.equal(rows.length, 230);
});

test("a position turned around within one second: the profit stays with the trade it closed", () => {
  const fill = (n: number, time: string, side: "buy" | "sell", quantity: number, price: number, pnl: number): Fill => ({
    key: String(n), exchange: "binance", market: "futures", symbol: "XRPUSDT", asset: "XRP", positionSide: "", executedAt: at(time), side, quantity, price, fee: 0, feeInCoin: 0, pnl, closes: false, leverage: null });
  const { trades } = buildRoundTrips([
    fill(1, "01:00:00", "buy", 10, 100, 0), fill(2, "02:00:00", "sell", 6, 110, 0), fill(3, "02:00:00", "sell", 10, 110, 100), fill(4, "03:00:00", "buy", 6, 105, 30),
    // Opened and closed in one second: the order of buying and selling is kept.
    fill(5, "04:00:00", "buy", 1, 100, 0), fill(6, "04:00:00", "sell", 1, 103, 3),
  ]);
  assert.deepEqual(trades.map(t => [t.direction, t.positionSize, t.realizedPnl]), [["buy", 10, 100], ["sell", 6, 30], ["buy", 1, 3]]);
});
