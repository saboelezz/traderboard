import { test } from "node:test";
import assert from "node:assert/strict";
import { okxAsk, okxConverts, okxQuarters, okxRecent, readBills, sizeFromFees, type Contract } from "./okx.ts";
import { KUCOIN_OPENED, contractOf, kucoinAccess, kucoinFutures, kucoinSpot, tradesFromLedger } from "./kucoin.ts";
import { fetchFills } from "./exchange-fills.ts";
import { buildRoundTrips } from "./round-trips.ts";
import { fetchBalance } from "./exchange-balance.ts";
import { detectSource, readTradeFile } from "./trade-file.ts";

const reply = (body: unknown) => new Response(JSON.stringify(body), { status: 200 });
const NOW = Date.UTC(2026, 11, 20), DAY = 86_400_000, near = (a: number | null, b: number, by = 1e-6) => assert.ok(a !== null && Math.abs(a - b) <= by, `${a} is not ${b}`);
let made = 0;
/** Each test gets a key of its own: the readers remember things about a key. */
const key = () => ({ apiKey: `test-key-${++made}`, apiSecret: "test-secret", passphrase: "p" });

// ── OKX ──────────────────────────────────────────────────────────────────────

test("OKX: futures in contracts become coins, and contracts paid in the coin become dollars", async () => {
  const fake = async (url: any) => {
    const u = String(url);
    if (u.includes("/public/instruments")) return reply({ code: "0", data: u.includes("SWAP") ? [{ instId: "BTC-USDT-SWAP", ctVal: "0.01", ctMult: "1", ctType: "linear" }, { instId: "BTC-USD-SWAP", ctVal: "100", ctMult: "1", ctType: "inverse" }] : [] });
    if (u.includes("instType=FUTURES")) return reply({ code: "0", data: [] });
    return reply({ code: "0", data: [
      { instId: "BTC-USDT-SWAP", ts: String(NOW), fillTime: String(NOW - 1000), side: "sell", posSide: "long", fillSz: "5", fillPx: "90000", fee: "-1.2", feeCcy: "USDT", fillPnl: "30", billId: "2", subType: "104" },
      { instId: "BTC-USDT-SWAP", ts: String(NOW - 5000), side: "buy", posSide: "long", fillSz: "5", fillPx: "89400", fee: "-1.1", feeCcy: "USDT", fillPnl: "0", billId: "1", subType: "3" },
      { instId: "BTC-USD-SWAP", ts: String(NOW - 9000), side: "buy", posSide: "net", fillSz: "3", fillPx: "50000", fee: "-0.00001", feeCcy: "BTC", fillPnl: "0.0002", billId: "0", subType: "1" },
    ] });
  };
  const { rows, forced } = await okxRecent(key(), "futures", NOW - DAY, NOW, fake as typeof fetch);
  assert.equal(rows.length, 3);
  assert.deepEqual([rows[0].quantity, rows[0].fee, rows[0].closes, rows[0].time], [0.05, 1.2, true, NOW - 1000]);
  assert.equal(rows[1].closes, false);
  assert.deepEqual([rows[2].symbol, rows[2].quantity, rows[2].inverse, rows[2].feeCoin, rows[2].positionSide], ["BTCUSD_PERP", 300, true, "USD", ""]);
  near(rows[2].fee, 0.5); near(rows[2].pnl, 10);
  assert.equal(forced.length, 1);
});

test("OKX: a key of another region is found, and an unknown key is refused", async () => {
  const seen: string[] = [];
  const europe = async (url: any) => { seen.push(new URL(String(url)).host); return reply(String(url).includes("eea.") ? { code: "0", data: [{ perm: "read_only" }] } : { code: "50119", msg: "API key doesn't exist" }); };
  const k = key();
  await okxAsk(k, "/api/v5/account/config", europe as typeof fetch);
  await okxAsk(k, "/api/v5/account/config", europe as typeof fetch);
  assert.deepEqual(seen, ["www.okx.com", "eea.okx.com", "eea.okx.com"]);
  await assert.rejects(okxAsk(key(), "/x", (async () => reply({ code: "50119" })) as typeof fetch), { code: "bad_key" });
});

test("OKX: quarters go back to February 2021, or to the chosen date", () => {
  const all = okxQuarters(NOW);
  assert.deepEqual([all[0], all.at(-1), all.length], ["2026Q3", "2021Q1", 23]);
  assert.deepEqual(okxQuarters(NOW, Date.UTC(2026, 3, 15)), ["2026Q3", "2026Q2"]);
  assert.equal(okxQuarters(Date.UTC(2026, 0, 5))[0], "2025Q4");
});

const HEAD = "instType,billId,subType,ts,balChg,posBalChg,bal,posBal,sz,px,ccy,pnl,fee,mgnMode,instId,ordId,execType,interest,tag,fillTime,tradeId,clOrdId";
const T = Date.UTC(2023, 4, 1);
const bill = (o: Record<string, string | number>) => HEAD.split(",").map(h => o[h] ?? "").join(",");
const CONTRACTS = new Map<string, Contract>([["BTC-USDT-SWAP", { size: 0.01, inverse: false }]]);

test("OKX history file: the two entries of a spot trade become one trade, whichever coin paid the fee", () => {
  const text = [HEAD,
    // Bought 0.1 BTC for 2,800 USDT, fee in BTC.
    bill({ instType: "SPOT", billId: 1, subType: 1, ts: T, balChg: 0.0999, sz: 0.1, px: 28000, ccy: "BTC", fee: -0.0001, instId: "BTC-USDT", ordId: 7, fillTime: T, tradeId: 70 }),
    bill({ instType: "SPOT", billId: 2, subType: 1, ts: T, balChg: -2800, sz: 0.1, px: 28000, ccy: "USDT", fee: 0, instId: "BTC-USDT", ordId: 7, fillTime: T, tradeId: 70 }),
    // Sold it for 2,900, fee in USDT. Sizes written per coin here.
    bill({ instType: "SPOT", billId: 3, subType: 2, ts: T + 5000, balChg: -0.1, sz: 0.1, px: 29000, ccy: "BTC", fee: 0, instId: "BTC-USDT", ordId: 8, fillTime: T + 5000, tradeId: 71 }),
    bill({ instType: "SPOT", billId: 4, subType: 2, ts: T + 5000, balChg: 2897.1, sz: 2900, px: 29000, ccy: "USDT", fee: -2.9, instId: "BTC-USDT", ordId: 8, fillTime: T + 5000, tradeId: 71 }),
    // Not a trade, and outside the asked dates.
    bill({ instType: "", billId: 5, subType: 11, ts: T, balChg: 500, ccy: "USDT" }),
    bill({ instType: "SPOT", billId: 6, subType: 1, ts: T - 9 * DAY, balChg: 1, sz: 1, px: 1, ccy: "XRP", instId: "XRP-USDT", ordId: 9, tradeId: 72 }),
  ].join("\r\n");
  const r = readBills("\uFEFF" + text, CONTRACTS, T - DAY, T + DAY);
  assert.equal(r.headers, null);
  assert.deepEqual(r.spot.map(x => [x.side, x.quantity, x.price, x.fee, x.feeCoin]), [["buy", 0.1, 28000, 0.0001, "BTC"], ["sell", 0.1, 29000, 2.9, "USDT"]]);
  assert.deepEqual([r.total, r.bad, r.futures.length], [6, 0, 0]);
});

test("OKX history file: futures, forced closes, funding and contracts that are no longer listed", () => {
  const f = (o: Record<string, string | number>) => bill({ instType: "SWAP", ccy: "USDT", instId: "BTC-USDT-SWAP", ordId: o.billId, tradeId: o.billId, ts: T, fillTime: T, execType: "T", ...o });
  const text = [HEAD,
    f({ billId: 1, subType: 3, sz: 10, px: 28000, fee: -1.4 }), f({ billId: 2, subType: 100, sz: 10, px: 27000, fee: -1.35, pnl: -100, ts: T + 1000, fillTime: T + 1000 }),
    f({ billId: 3, subType: 173, sz: 0, px: 0, pnl: -0.8, balChg: -0.8 }),
    // LUNA had 1 coin in a contract: 0.05% of 100 × 80 is a fee of 4.
    f({ billId: 4, subType: 1, sz: 100, px: 80, fee: -4, instId: "LUNA-USDT-SWAP" }), f({ billId: 5, subType: 101, sz: 100, px: 81, fee: -4, instId: "LUNA-USDT-SWAP" }),
    f({ billId: 6, subType: 1, sz: 2, px: 30000, fee: -0.000003, pnl: 0, ccy: "BTC", instId: "BTC-USD-230630", instType: "FUTURES" }),
    f({ billId: 7, subType: 1, sz: 5, px: 3, fee: 0, instId: "GONE-USDT-SWAP" }),
  ].join("\n");
  const r = readBills(text, CONTRACTS, 0, NOW);
  assert.deepEqual(r.futures.map(x => [x.symbol, x.side, x.quantity, x.positionSide, x.closes]), [
    ["BTC-USDT-SWAP", "buy", 0.1, "long", false], ["BTC-USDT-SWAP", "sell", 0.1, "long", true],
    ["LUNA-USDT-SWAP", "buy", 100, "", false], ["LUNA-USDT-SWAP", "buy", 100, "", false],
    ["BTCUSD_230630", "buy", 200, "", false],
  ]);
  assert.deepEqual([r.forced.length, r.funding.map(x => x.amount), r.unknown], [2, [-0.8], ["GONE-USDT-SWAP"]]);
  assert.ok(r.guessed.includes("LUNA-USDT-SWAP"));
  assert.deepEqual(readBills("a,b,c\n1,2,3", CONTRACTS, 0, NOW).headers, ["a", "b", "c"]);
});

test("OKX: contract sizes from fees, for makers' prices and every size", () => {
  for (const size of [0.001, 0.01, 0.1, 1, 10, 100, 1000]) for (const rate of [0.0002, 0.0005, 0.001]) assert.equal(sizeFromFees([{ size: 7, price: 12, fee: -7 * 12 * size * rate, taker: true }]), size);
  assert.equal(sizeFromFees([{ size: 7, price: 12, fee: 0, taker: true }]), null);
});

test("OKX: Convert trades, only the finished ones", async () => {
  const one = { baseCcy: "BTC", quoteCcy: "USDT", side: "sell", fillPx: "60000", fillBaseSz: "0.1", fillQuoteSz: "6000", ts: String(NOW - DAY), state: "fullyFilled" };
  const rows = await okxConverts(key(), 0, NOW, (async () => reply({ code: "0", data: [one, { ...one, state: "rejected" }] })) as typeof fetch);
  assert.deepEqual(rows.map(r => [r.symbol, r.side, r.quantity, r.price]), [["BTC-USDT", "sell", 0.1, 60000]]);
});

// ── KuCoin ───────────────────────────────────────────────────────────────────

test("KuCoin: only General passes", () => {
  assert.equal(kucoinAccess("General").readOnly, true);
  for (const p of ["General,Spot", "General,Futures", "General,Transfer", "General,Withdrawal", "Spot", ""]) assert.equal(kucoinAccess(p).readOnly, false, p);
});

const about = (symbol: string, orderId: string, tradeId: string) => JSON.stringify({ symbol, orderId, tradeId });
/** A small KuCoin: `answers` maps the start of a path to data. */
const kucoin = (answers: Record<string, (q: URLSearchParams) => unknown>, asked: string[] = []) => (async (url: any) => {
  const u = new URL(String(url));
  asked.push(u.pathname);
  const found = answers[u.pathname];
  return reply(found ? { code: "200000", data: found(u.searchParams) } : { code: "404", msg: "not here" });
}) as typeof fetch;

test("KuCoin spot: the ledger names the pairs, their trades follow, and what is not listed is put together", async () => {
  const t = NOW - DAY, asked: string[] = [];
  const fake = kucoin({
    "/api/v1/hf/accounts/ledgers": () => [
      { id: "1", currency: "BTC", amount: "0.1", fee: "0", direction: "in", bizType: "TRADE_EXCHANGE", accountType: "TRADE_HF", createdAt: String(t), context: about("BTC-USDT", "A", "1") },
      { id: "2", currency: "USDT", amount: "6006", fee: "6", direction: "out", bizType: "TRADE_EXCHANGE", accountType: "TRADE_HF", createdAt: String(t), context: about("BTC-USDT", "A", "1") },
      // The trade list has nothing for this one: sold 2 ETH at 3,000 with a fee of 6.
      { id: "3", currency: "ETH", amount: "2", fee: "0", direction: "out", bizType: "TRADE_EXCHANGE", accountType: "TRADE_HF", createdAt: String(t), context: about("ETH-USDT", "B", "2") },
      { id: "4", currency: "USDT", amount: "5994", fee: "6", direction: "in", bizType: "TRADE_EXCHANGE", accountType: "TRADE_HF", createdAt: String(t), context: about("ETH-USDT", "B", "2") },
      { id: "5", currency: "USDT", amount: "50", fee: "0", direction: "in", bizType: "TRANSFER", accountType: "TRADE_HF", createdAt: String(t), context: "" },
    ],
    "/api/v1/hf/fills": q => ({ items: q.get("symbol") === "BTC-USDT" ? [
      { id: 1, symbol: "BTC-USDT", orderId: "A", tradeId: 1, side: "buy", price: "60000", size: "0.1", fee: "6", feeCurrency: "USDT", createdAt: t },
      { id: 0, symbol: "BTC-USDT", orderId: "Z", tradeId: 9, side: "buy", price: "1", size: "1", fee: "0", feeCurrency: "USDT", createdAt: t - 30 * DAY },
    ] : [] }),
  }, asked);
  const r = await kucoinSpot(key(), NOW - 7 * DAY, NOW, [], fake, NOW);
  assert.deepEqual(r.rows.map(x => [x.symbol, x.side, x.quantity, x.price, x.fee, x.feeCoin]), [["BTC-USDT", "buy", 0.1, 60000, 6, "USDT"], ["ETH-USDT", "sell", 2, 3000, 6, "USDT"]]);
  assert.deepEqual([r.rebuilt, r.bad, r.symbols], [1, 0, ["BTC-USDT", "ETH-USDT"]]);
});

test("KuCoin spot: old weeks come from the old list, page by page, and the oldest from the first one", async () => {
  const at = Date.UTC(2020, 5, 3), row = (n: number, side = "buy") => ({ symbol: "KCS-USDT", orderId: `o${n}`, tradeId: `t${n}`, side, price: "1.2", size: "10", fee: "0.01", feeCurrency: "USDT", createdAt: at + n * 1000 });
  const fake = kucoin({ "/api/v1/fills": q => q.get("tradeType") === "TRADE" ? { totalPage: 2, items: [row(Number(q.get("currentPage")))] } : q.get("tradeType") === "MARGIN_TRADE" ? { totalPage: 1, items: [row(5, "sell")] } : { totalPage: 0, items: [] } });
  const r = await kucoinSpot(key(), at - DAY, at + DAY, [], fake, NOW);
  assert.deepEqual(r.rows.map(x => [x.side, x.time - at, x.market ?? "spot"]), [["buy", 1000, "spot"], ["buy", 2000, "spot"], ["sell", 5000, "margin"]]);
  const first = await kucoinSpot(key(), KUCOIN_OPENED, KUCOIN_OPENED + 30 * DAY, [], kucoin({ "/api/v1/hist-orders": () => ({ totalPage: 1, items: [{ symbol: "SNOV-ETH", side: "sell", amount: "100", dealPrice: "0.0001", dealValue: "0.01", fee: "0.00001", createdAt: KUCOIN_OPENED / 1000 + 60 }] }) }), NOW);
  assert.deepEqual(first.rows.map(x => [x.symbol, x.quantity, x.feeCoin, x.time]), [["SNOV-ETH", 100, "ETH", KUCOIN_OPENED + 60_000]]);
});

test("KuCoin: a broken pair of ledger entries is counted, not guessed", () => {
  const e = { symbol: "BTC-USDT", order: "A", trade: "1", coin: "BTC", amount: 1, fee: 0, incoming: true, time: NOW, margin: false as const };
  assert.deepEqual(tradesFromLedger([e]), { rows: [], bad: 1 });
});

const CONTRACT_LIST = [
  { symbol: "XBTUSDTM", type: "FFWCSX", baseCurrency: "XBT", quoteCurrency: "USDT", settleCurrency: "USDT", multiplier: 0.001, isInverse: false, expireDate: NOW + 5 * DAY },
  { symbol: "XBTUSDM", baseCurrency: "XBT", quoteCurrency: "USD", settleCurrency: "XBT", multiplier: -1, isInverse: true, expireDate: null },
];
const futuresFill = (o: object) => ({ symbol: "XBTUSDTM", tradeId: "1", orderId: "1", side: "buy", size: 100, price: "60000", fee: "3.6", feeCurrency: "USDT", tradeType: "trade", positionSide: "BOTH", ...o });

test("KuCoin futures: lots become coins, liquidations are marked, funding is no trade", async () => {
  const at = (n: number) => (NOW - DAY + n) * 1e6;
  const items = [futuresFill({ tradeTime: at(0) }), futuresFill({ tradeId: "2", side: "sell", price: "59000", tradeType: "liquid", tradeTime: at(5000) }), futuresFill({ tradeId: "3", tradeType: "funding", tradeTime: at(0) }),
    futuresFill({ symbol: "XBTUSDM", tradeId: "4", size: 6000, fee: "0.0001", feeCurrency: "XBT", tradeTime: at(0) }), futuresFill({ symbol: "XBTUSDM", tradeId: "5", side: "sell", size: 6000, price: "66000", fee: "0.0001", feeCurrency: "XBT", tradeTime: at(9000) })];
  const fake = kucoin({ "/api/v1/contracts/active": () => CONTRACT_LIST, "/api/v1/fills": q => ({ totalPage: 1, items: Number(q.get("endAt")) >= NOW ? items : [] }) });
  const r = await kucoinFutures(key(), NOW - 20 * DAY, NOW + 1, fake, NOW);
  assert.deepEqual(r.rows.map(x => [x.symbol, x.side, x.quantity]), [["BTC-USDT-SWAP", "buy", 0.1], ["BTC-USDT-SWAP", "sell", 0.1], ["BTCUSD_PERP", "buy", 6000], ["BTCUSD_PERP", "sell", 6000]]);
  assert.equal(r.forced.length, 1);
  near(r.rows[2].fee, 6);

  // Through the whole import: profit in dollars, also where KuCoin states none.
  const found = await fetchFills({ exchange: "kucoin", market: "futures", ...key(), since: null, until: new Date(NOW), symbols: [] }, fake, NOW);
  const { trades } = buildRoundTrips(found.fills), by = (s: string) => trades.find(t => t.symbol === s)!;
  near(by("BTCUSDT").realizedPnl, -100);
  const coin = trades.find(t => t !== by("BTCUSDT"))!;
  near(coin.realizedPnl, 600, 0.01); near(coin.positionSize, 0.1);
  assert.equal(found.flows?.[0].kind, "liquidation");
});

test("KuCoin spot: nothing is missed after three weeks without a connection", async () => {
  const fake = kucoin({ "/api/v1/fills": q => ({ totalPage: 1, items: q.get("tradeType") === "TRADE" && Number(q.get("startAt")) <= NOW - 18 * DAY && Number(q.get("endAt")) > NOW - 18 * DAY
    ? [{ symbol: "KCS-USDT", orderId: "o", tradeId: "t", side: "buy", price: "10", size: "1", fee: "0", feeCurrency: "USDT", createdAt: NOW - 18 * DAY }] : [] }) });
  const found = await fetchFills({ exchange: "kucoin", market: "spot", ...key(), since: new Date(NOW - 21 * DAY), until: new Date(NOW), symbols: [] }, fake, NOW);
  assert.deepEqual([found.fills.length, found.notes.length], [1, 0]);
});

test("contracts with an end date, and OKX futures settled in dollars", async () => {
  assert.equal(contractOf({ symbol: "XBTMZ26", type: "FFICSX", baseCurrency: "XBT", quoteCurrency: "USD", multiplier: -1, isInverse: true, expireDate: Date.UTC(2026, 11, 25, 8) }).name, "BTCUSD_261225");
  const ids = ["BTC-USD_UM-261225", "SOL-USD_UM_XPERP-310912"], fake = async (url: any) => {
    const u = String(url), fut = u.includes("instType=FUTURES");
    if (u.includes("/public/instruments")) return reply({ code: "0", data: fut ? ids.map(instId => ({ instId, ctVal: "0.01", ctMult: "1", ctType: "linear" })) : [] });
    return reply({ code: "0", data: fut ? ids.flatMap((instId, i) => [["sell", "110", NOW - 1000], ["buy", "100", NOW - 9000]].map(([side, fillPx, ts]) =>
      ({ instId, side, posSide: "net", fillSz: "100", fillPx, fee: "-0.05", feeCcy: "USDC", fillPnl: side === "sell" ? "10" : "0", ts, billId: String(i), subType: "1" }))) : [] });
  };
  const found = await fetchFills({ exchange: "okx", market: "futures", ...key(), since: new Date(NOW - DAY), until: new Date(NOW), symbols: [] }, fake as typeof fetch, NOW);
  const { trades } = buildRoundTrips(found.fills);
  assert.deepEqual([found.issues, trades.length], [[], 2]);
  assert.deepEqual(trades.map(t => t.asset).sort(), ["BTC", "SOL"]);
  for (const t of trades) { near(t.realizedPnl, 10); near(t.positionSize, 1); near(t.fees, 0.1); }
});

test("KuCoin: a wrong passphrase is a bad key, too many requests is not", async () => {
  const api = (code: string) => fetchFills({ exchange: "kucoin", market: "futures", ...key(), since: null, until: new Date(NOW), symbols: [] }, (async () => reply({ code, msg: "no" })) as typeof fetch, NOW);
  await assert.rejects(api("400004"), { code: "bad_key" });
  await assert.rejects(api("400006"), { code: "bad_key" });
});

test("balances of OKX and KuCoin count the funding account", async () => {
  const okx = async (url: any) => reply(String(url).includes("/asset/balances") ? { code: "0", data: [{ ccy: "USDT", bal: "50" }] } : { code: "0", data: [{ totalEq: "1000", details: [{ ccy: "USDT", eq: "1000", eqUsd: "1000" }] }] });
  assert.equal((await fetchBalance({ exchange: "okx", market: "spot", ...key() }, okx as typeof fetch)).total, 1050);
  const kc = kucoin({ "/api/v1/accounts": () => [{ currency: "BTC", type: "trade", available: "0.1", holds: "0" }, { currency: "USDT", type: "main", available: "20", holds: "5" }], "/api/v1/market/allTickers": () => ({ ticker: [{ symbol: "BTC-USDT", last: "60000" }] }) });
  near((await fetchBalance({ exchange: "kucoin", market: "spot", ...key() }, kc)).total, 6025);
});

test("KuCoin's own files are recognised, today's and the old ones", () => {
  const now = `UID,Account Type,Order ID,Symbol,Side,Order Type,Avg. Filled Price,Filled Amount,Filled Volume,Filled Volume (USDT),Filled Time(UTC+08:00),Fee,Tax,Maker/Taker,Fee Currency
****1,mainAccount,A1,BTC-USDT,BUY,LIMIT,60000,0.1,6000,6000,2024-05-01 08:00:00,6,,TAKER,USDT
****1,mainAccount,A2,BTC-USDT,SELL,LIMIT,61000,0.1,6100,6100,2024-05-02 08:00:00,6.1,,TAKER,USDT`;
  assert.deepEqual(detectSource(now), { exchange: "kucoin", market: "spot" });
  const read = (csv: string) => readTradeFile(csv, { exchange: "kucoin", market: "spot", userZone: "Asia/Riyadh", raw: true, now: new Date(NOW) });
  const r = read(now);
  assert.equal(r.issues.length, 0);
  assert.deepEqual(r.raw.map(x => [x.symbol, x.side, x.quantity, x.price, x.fee, x.feeCoin]), [["BTC-USDT", "buy", 0.1, 60000, 6, "USDT"], ["BTC-USDT", "sell", 0.1, 61000, 6.1, "USDT"]]);
  assert.equal(new Date(r.raw[0].time).toISOString(), "2024-05-01T00:00:00.000Z");

  const old = "tradeCreatedAt,orderId,symbol,side,price,size,funds,fee,liquidity,feeCurrency,orderType\n2020-05-01 08:00:00,a1,KCS-USDT,buy,1.2,10,12,0.012,taker,USDT,limit";
  assert.deepEqual(detectSource(old), { exchange: "kucoin", market: "spot" });
  const o = read(old);
  assert.deepEqual(o.raw.map(x => [x.symbol, x.quantity, x.price]), [["KCS-USDT", 10, 1.2]]);
  assert.equal(new Date(o.raw[0].time).toISOString(), "2020-05-01T00:00:00.000Z"); // the old files are in Singapore's time
});
