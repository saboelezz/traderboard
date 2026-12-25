import { test } from "node:test";
import assert from "node:assert/strict";
import { detectSource, readTradeFile, type FileOptions } from "./trade-file.ts";
import { buildRoundTrips } from "./round-trips.ts";
import { clockFor, wallToUtc } from "./user-time.ts";

const now = new Date("2026-12-16T12:00:00Z");
const read = (csv: string, o: Partial<FileOptions> = {}) =>
  readTradeFile(csv, { exchange: "manual", market: "spot", userZone: "Asia/Riyadh", now, ...o });
const near = (a: number | null | undefined, b: number) => assert.ok(a != null && Math.abs(a - b) < 1e-6, `${a} is not ${b}`);

test("columns exactly as the Import page lists them", () => {
  const r = read("timestamp,symbol,direction,positionSize,entryPrice,exitPrice,fees,realizedPnl\n2026-12-01 10:00:00,BTCUSDT,buy,0.5,40000,41000,2,500");
  const t = r.trades[0];
  assert.equal(r.issues.length, 0);
  near(t.positionSize, 0.5); near(t.entryPrice, 40000); near(t.exitPrice, 41000); near(t.realizedPnl, 500); near(t.fees, 2);
  assert.equal(t.asset, "BTC");
  assert.equal(t.timestamp.toISOString(), "2026-12-01T07:00:00.000Z"); // Riyadh time
});

test("result is worked out from entry and exit, for both directions", () => {
  const r = read("date,symbol,side,quantity,entry_price,exit_price,fees\n2026-12-01,BTCUSDT,buy,2,100,110,1\n2026-12-01,BTCUSDT,sell,2,100,110,1");
  near(r.trades[0].realizedPnl, 20);
  near(r.trades[1].realizedPnl, -20);
});

test("Binance spot trade history: newest first, units in the cells, fee in the coin", () => {
  const r = read([
    '"Date(UTC)","Pair","Side","Price","Executed","Amount","Fee"',
    '"2026-11-03 12:00:00","BTCUSDT","SELL","41000","0.4995BTC","20479.5USDT","20.4795USDT"',
    '"2026-11-03 10:00:00","BTCUSDT","BUY","40000","0.5BTC","20000USDT","0.0005BTC"',
  ].join("\n"), { exchange: "binance" });
  assert.equal(r.zone.fromFile, true);
  const { trades, unmatched } = buildRoundTrips(r.fills);
  assert.equal(unmatched.length, 0);
  assert.equal(trades.length, 1);
  const t = trades[0];
  assert.equal(t.isOpen, false);
  assert.equal(t.timestamp.toISOString(), "2026-11-03T10:00:00.000Z");
  assert.equal(t.closedAt!.toISOString(), "2026-11-03T12:00:00.000Z");
  near(t.realizedPnl! - t.fees, 20479.5 - 20.4795 - 20000); // what actually changed in the wallet
});

test("older Binance layout, with the fee paid in BNB reported, not invented", () => {
  const r = read("Date(UTC),Market,Type,Price,Amount,Total,Fee,Fee Coin\n2026-11-03 10:00:00,ETHUSDT,BUY,2000,1,2000,0.002,BNB", { exchange: "binance" });
  near(r.fills[0].quantity, 1);
  assert.deepEqual(r.notes, [{ code: "fee_coin", value: "BNB", count: 1 }]);
});

test("short years in new Binance files", () => {
  const r = read("Date(UTC),Pair,Side,Price,Executed,Amount,Fee\n26-11-05 10:00:00,BTCUSDT,BUY,40000,0.5BTC,20000USDT,0USDT", { exchange: "binance" });
  assert.equal(r.fills[0].executedAt.toISOString(), "2026-11-05T10:00:00.000Z");
});

test("Binance futures: the exchange's own profit is used, even without the opening", () => {
  const r = read([
    "Time(UTC),Symbol,Side,Price,Quantity,Amount,Fee,Realized Profit",
    "2026-11-03 10:00:00,ETHUSDT,SELL,2100,1,2100,1,100",
    "2026-11-03 11:00:00,ETHUSDT,SELL,2200,1,2200,1,0",
    "2026-11-03 12:00:00,ETHUSDT,BUY,2150,1,2150,1,50",
  ].join("\n"), { exchange: "binance", market: "futures" });
  const { trades } = buildRoundTrips(r.fills);
  assert.equal(trades.length, 2);
  near(trades[0].realizedPnl, 100); near(trades[0].entryPrice, 2000); assert.equal(trades[0].direction, "buy"); assert.equal(trades[0].closedAt, null);
  near(trades[1].realizedPnl, 50); assert.equal(trades[1].direction, "sell"); near(trades[1].fees, 2);
});

test("Bybit closed P&L: the closing order's side is turned round, and fees are not counted twice", () => {
  const r = read("Contracts,Closing Direction,Qty,Entry Price,Exit Price,Closed P&L,Exit Type,Filled/Settlement Time(UTC+0)\nBTCUSDT,Sell,0.5,40000,41000,477.5,Trade,2026-11-03 10:00", { exchange: "bybit", market: "futures" });
  const t = r.trades[0];
  assert.equal(t.direction, "buy");
  near(t.realizedPnl! - t.fees, 477.5);
  near(t.fees, 22.5);
});

test("Bybit trade log: opens and closes in hedge mode, other rows skipped", () => {
  const r = read([
    "Time,Currency,Contract,Type,Direction,Quantity,Position,Filled Price,Funding,Fee Paid,Cash Flow,Change,Wallet Balance,Fee Rate,Trade ID,Order ID",
    "2026-11-03 10:00:00,USDT,BTCUSDT,TRADE,Open Long,1,1,40000,0,24,0,-24,0,0,a,a",
    "2026-11-03 10:30:00,USDT,BTCUSDT,TRADE,Open Short,1,1,40500,0,24,0,-24,0,0,b,b",
    "2026-11-03 11:00:00,USDT,BTCUSDT,FUNDING,,1,1,40500,1,0,0,-1,0,0,c,c",
    "2026-11-03 12:00:00,USDT,BTCUSDT,TRADE,Close Long,1,0,41000,0,24,1000,976,0,0,d,d",
    "2026-11-03 13:00:00,USDT,BTCUSDT,TRADE,Close Short,1,0,40000,0,24,500,476,0,0,e,e",
  ].join("\n"), { exchange: "bybit", market: "futures" });
  assert.equal(r.skipped, 1);
  const { trades } = buildRoundTrips(r.fills);
  assert.deepEqual(trades.map(t => [t.direction, Math.round(t.realizedPnl!)]), [["buy", 1000], ["sell", 500]]);
});

test("OKX: negative fee is a cost, zone comes from the line above the header", () => {
  const r = read([
    "UID: 1,Account Type: Trading,Time zone: UTC+3",
    "id,Order id,Time,Trade Type,Symbol,Action,Amount,Trading Unit,Filled Price,PnL,Fee,Fee Unit",
    "1,1,2026-11-03 10:00:00,Perp,BTC-USDT-SWAP,Open long,0.5,BTC,40000,0,-2,USDT",
    "2,2,2026-11-03 12:00:00,Perp,BTC-USDT-SWAP,Close long,0.5,BTC,41000,500,-2,USDT",
  ].join("\n"), { exchange: "okx" });
  assert.equal(r.zone.value, "UTC+3");
  const { trades } = buildRoundTrips(r.fills);
  assert.equal(trades.length, 1);
  assert.equal(trades[0].timestamp.toISOString(), "2026-11-03T07:00:00.000Z");
  assert.equal(trades[0].asset, "BTC"); assert.equal(trades[0].instrumentType, "futures");
  near(trades[0].fees, 4); near(trades[0].realizedPnl, 500);
});

test("numbers: thousands separators, decimal commas, currency signs, Arabic digits", () => {
  near(read('date,symbol,side,quantity,entry price,exit price\n2026-12-01,BTCUSDT,buy,0.5,"40,000","$41,000.50"').trades[0].exitPrice, 41000.5);
  const eu = read("date;symbol;side;quantity;entry price;exit price\n2026-12-01;BTCUSDT;buy;0,5;40.000,25;41.000,75").trades[0];
  near(eu.positionSize, 0.5); near(eu.entryPrice, 40000.25); near(eu.exitPrice, 41000.75);
  const ar = read("التاريخ,الرمز,الاتجاه,الكمية,سعر الدخول,سعر الخروج\n٢٠٢٦-١٢-٠١,BTCUSDT,شراء,٠٫٥,٤٠٠٠٠,٤١٠٠٠").trades[0];
  near(ar.positionSize, 0.5); near(ar.realizedPnl, 500);
});

test("a number that cannot be read rejects the row", () => {
  const r = read('date,symbol,side,quantity,entry price\n2026-12-01,BTCUSDT,buy,0.5,40k-ish\n2026-12-01,BTCUSDT,buy,0.5,"4,00,00"');
  assert.deepEqual(r.issues.map(i => [i.row, i.code]), [[2, "number"], [3, "number"]]);
});

test("dates: read from evidence in the file, otherwise ask", () => {
  const head = "date,symbol,side,quantity,entry price\n";
  const row = (d: string) => `${d},BTCUSDT,buy,1,100\n`;
  assert.equal(read(head + row("05/11/2026") + row("13/11/2026")).trades[0].timestamp.toISOString().slice(0, 7), "2026-11");
  assert.equal(read(head + row("11/05/2026") + row("11/13/2026")).trades[0].timestamp.toISOString().slice(0, 7), "2026-11");
  assert.equal(read(head + row("05/11/2026")).dateQuestion, "05/11/2026");
  assert.equal(read(head + row("05/11/2026"), { dateOrder: "dmy" }).trades[0].timestamp.toISOString().slice(0, 10), "2026-11-04"); // midnight in Riyadh
  assert.equal(read(head + row("12/01/2027"), { dateOrder: "dmy" }).issues[0].code, "future");
  assert.equal(read(head + row("2026-02-30")).issues[0].code, "date");
  assert.equal(read(head + row("5 Nov 2026 3:30 PM")).trades[0].timestamp.toISOString(), "2026-11-05T12:30:00.000Z");
});

test("missing columns stop the import, and can be chosen by hand", () => {
  const csv = "when,what,side,how many,paid,got\n2026-12-01,BTCUSDT,buy,1,100,120";
  const first = read(csv);
  assert.deepEqual(first.missing, ["time", "symbol", "quantity", "price"]);
  assert.equal(first.trades.length, 0);
  const second = read(csv, { columns: { time: "when", symbol: "what", quantity: "how many", entryPrice: "paid", exitPrice: "got" } });
  near(second.trades[0].realizedPnl, 20);
});

test("files that are not trades, or not dollars, are explained", () => {
  assert.equal(read("User_ID,UTC_Time,Account,Operation,Coin,Change,Remark\n1,2026-11-03 10:00:00,Spot,Buy,BTC,0.5,", { exchange: "binance" }).problem, "balance_log");
  assert.equal(read("PK\u0003\u0004 something").problem, "not_text");
  assert.equal(read("").problem, "empty");
  const r = read("Date(UTC),Pair,Side,Price,Executed,Amount,Fee\n2026-11-03 10:00:00,ETHBTC,BUY,0.05,1ETH,0.05BTC,0ETH\n2026-11-03 10:00:00,BTCUSDT,HOLD,1,1BTC,1USDT,0USDT", { exchange: "binance" });
  assert.deepEqual(r.issues.map(i => i.code), ["not_dollars", "side"]);
});

test("a sale without its purchase is reported, not turned into a short", () => {
  const r = read("Date(UTC),Pair,Side,Price,Executed,Amount,Fee\n2026-11-03 10:00:00,BTCUSDT,SELL,40000,1BTC,40000USDT,0USDT", { exchange: "binance" });
  const { trades, unmatched } = buildRoundTrips(r.fills);
  assert.equal(trades.length, 0);
  assert.equal(unmatched.length, 1);
});

test("part closed: finished part and open rest, adding up to the same fees", () => {
  const r = read([
    "timestamp,symbol,side,price,amount,fee",
    "2026-12-01 10:00:00,BTCUSDT,buy,100,1,1", "2026-12-01 11:00:00,BTCUSDT,buy,200,1,1", "2026-12-01 12:00:00,BTCUSDT,sell,180,1,1",
  ].join("\n"));
  const { trades } = buildRoundTrips(r.fills);
  assert.deepEqual(trades.map(t => t.isOpen), [false, true]);
  near(trades[0].realizedPnl, 30); near(trades[0].fees, 2); near(trades[1].fees, 1); near(trades[1].entryPrice, 150);
});

test("a futures fill that closes a long and opens a short is split", () => {
  const r = read([
    "timestamp,symbol,side,price,amount,fee",
    "2026-12-01 10:00:00,BTCUSDT,buy,100,1,1", "2026-12-01 11:00:00,BTCUSDT,sell,110,3,3", "2026-12-01 12:00:00,BTCUSDT,buy,105,2,2",
  ].join("\n"), { market: "futures" });
  const { trades } = buildRoundTrips(r.fills);
  assert.deepEqual(trades.map(t => [t.direction, Math.round(t.realizedPnl!)]), [["buy", 10], ["sell", 10]]);
  near(trades.reduce((s, t) => s + t.fees, 0), 6);
});

test("any mix of files gives the same trades, and profit equals the cash flow", () => {
  let seed = 7;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  let held = 0, cash = 0;
  const rows: string[] = [];
  for (let i = 0; i < 400; i++) {
    const last = i === 399;
    const price = 100 + Math.round(rand() * 50), buy = !last && (held <= 0 || rand() < 0.5);
    const amount = last ? held : buy ? 1 + Math.floor(rand() * 5) : Math.min(held, 1 + Math.floor(rand() * 5));
    if (!amount) continue;
    held += buy ? amount : -amount; cash += (buy ? -1 : 1) * price * amount - 0.5;
    rows.push(`${new Date(Date.UTC(2026, 0, 1, i)).toISOString()},BTCUSDT,${buy ? "buy" : "sell"},${price},${amount},0.5`);
  }
  const fills = read("timestamp,symbol,side,price,amount,fee\n" + rows.join("\n")).fills;
  const a = buildRoundTrips(fills).trades;
  const b = buildRoundTrips([...fills].sort(() => rand() - 0.5)).trades;
  assert.deepEqual(a, b);
  near(Math.round(a.reduce((s, t) => s + t.realizedPnl! - t.fees, 0) * 1e6) / 1e6, Math.round(cash * 1e6) / 1e6);
});

test("the customer's day, not the UTC day", () => {
  const riyadh = clockFor("Asia/Riyadh");
  assert.equal(riyadh.day(new Date("2026-11-30T22:30:00Z")), "2026-12-01");
  assert.equal(riyadh.startOfDay("2026-12-01").toISOString(), "2026-11-30T21:00:00.000Z");
  assert.equal(riyadh.endOfDay("2026-11-30").getTime(), riyadh.startOfDay("2026-12-01").getTime());
  // Clocks change: that day is 23 hours long in New York.
  const ny = clockFor("America/New_York");
  assert.equal((ny.endOfDay("2026-03-08").getTime() - ny.startOfDay("2026-03-08").getTime()) / 3_600_000, 23);
  assert.equal(new Date(wallToUtc(Date.UTC(2026, 6, 1, 9), "America/New_York")).toISOString(), "2026-07-01T13:00:00.000Z");
});

test("each exchange's own layout is recognised, whatever the menu says", () => {
  const of = (header: string, row = "") => { const s = detectSource(header + "\n" + row); return s && `${s.exchange} ${s.market}`; };
  assert.equal(of("Date(UTC),Pair,Side,Price,Executed,Amount,Fee"), "binance spot");
  assert.equal(of("Date(UTC),Pair,Base Asset,Quote Asset,Type,Price,Amount,Total,Fee,Fee Coin"), "binance spot");
  assert.equal(of("Date(UTC),Market,Type,Price,Amount,Total,Fee,Fee Coin"), "binance spot");
  assert.equal(of("Date(UTC),Pair,Side,Price,Quantity,Amount,Fee,Realized Profit"), "binance futures");
  assert.equal(of("Time(UTC),Symbol,Side,Price,Quantity,Amount,Fee,Realized Profit"), "binance futures");
  assert.equal(of("Spot Pairs,Order Type,Direction,feeCoin,ExecFeeV2,Filled Value,Filled Price,Filled Quantity,Fees,Transaction ID,Order No.,Timestamp (UTC)"), "bybit spot");
  assert.equal(of("Contracts,Closing Direction,Qty,Entry Price,Exit Price,Closed P&L,Exit Type,Filled/Settlement Time(UTC+0)"), "bybit futures");
  assert.equal(of("Market,Order Quantity,Entry Price,Exit Price,Trade Type,Realized P&L,Trade time"), "bybit futures");
  assert.equal(of("Contracts,Side,Type,Status,Trade Price,Trade Quantity,Trade Value,Order Price,Order Type,Trade Type,Maker/Taker,Fee Rate,Fee,Trade Time,Closed P&L"), "bybit futures");
  assert.equal(of("Currency,Contract,Type,Direction,Quantity,Position,Filled Price,Funding,Fee Paid,Cash Flow,Change,Wallet Balance,Action,Time", "USDT,BTCUSDT,TRADE,Open Long,1,1,40000,0,24,0,-24,0,,2026-11-03 10:00:00"), "bybit futures");
  const okx = "id,Order id,Time,Trade Type,Symbol,Action,Amount,Trading Unit,Filled Price,PnL,Fee,Fee Unit";
  assert.equal(of("UID: 1,Account Type: Trading,Time zone: UTC+3\n" + okx, "1,1,2026-11-03 10:00:00,Perp,BTC-USDT-SWAP,Open long,0.5,BTC,40000,0,-2,USDT"), "okx futures");
  assert.equal(of(okx, "1,1,2026-11-03 10:00:00,Spot,BTC-USDT,Buy,0.5,BTC,40000,0,-2,USDT"), "okx spot");
});

test("a spreadsheet or an unknown layout is left to the customer", () => {
  for (const h of ["open_time,close_time,symbol,direction,size,entry_price,exit_price,fees,notes", "timestamp,symbol,side,price,amount,fee",
    "date,symbol,side,quantity,entry_price,exit_price,fees", "Order time,Trading pair,Category,Direction,Price,Amount,Filled quantity,Average price,Trading volume,Status,Order ID,Fees", "", "hello"]) {
    assert.equal(detectSource(h + "\n1,2,3"), null, h);
  }
});

test("Bybit trade history: opening and closing times are both there", () => {
  const r = read([
    "Contracts,Side,Type,Status,Trade Price,Trade Quantity,Trade Value,Order Price,Order Type,Trade Type,Maker/Taker,Fee Rate,Fee,Trade Time,Closed P&L",
    "BTCUSDT,Buy,Market,Filled,40000,0.5,20000,40100,Market,Trade,Taker,0.0005,10,2026-11-03 10:00:00,0",
    "BTCUSDT,Buy,,,40500,0.5,20250,,,Funding,,0.0001,2,2026-11-03 12:00:00,0",
    "BTCUSDT,Sell,Market,Filled,41000,0.5,20500,40900,Market,Trade,Taker,0.0005,10,2026-11-03 13:00:00,500",
  ].join("\n"), { exchange: "bybit", market: "futures" });
  const { trades } = buildRoundTrips(r.fills);
  assert.equal(r.skipped, 1);
  assert.equal(trades.length, 1);
  assert.equal(trades[0].closedAt!.getTime() - trades[0].timestamp.getTime(), 3 * 3_600_000);
  near(trades[0].realizedPnl!, 500);
  near(trades[0].fees, 20);
});

test("both Bybit closed P&L layouts say that the opening time is missing", () => {
  for (const csv of ["Contracts,Closing Direction,Qty,Entry Price,Exit Price,Closed P&L,Exit Type,Filled/Settlement Time(UTC+0)\nBTCUSDT,Sell,0.5,40000,41000,477.5,Trade,2026-11-03 10:00",
    "Market,Order Quantity,Entry Price,Exit Price,Trade Type,Realized P&L,Trade time\nBTCUSDT,0.5,40000,41000,Sell,477.5,2026-11-03 10:00:00"]) {
    const r = read(csv, { exchange: "bybit", market: "futures" });
    assert.equal(r.trades[0].direction, "buy");
    near(r.trades[0].realizedPnl! - r.trades[0].fees, 477.5);
    assert.deepEqual(r.notes.map(n => n.code), ["bybit_one_time"]);
  }
});

test("Bitget orders with the columns its help page lists", () => {
  const r = read([
    "Order time,Trading pair,Category,Direction,Price,Amount,Filled quantity,Average price,Trading volume,Status,Order ID,Fees",
    "2026-11-03 10:00:00,BTCUSDT,USDT-M Futures,Open long,40100,0.5,0.5,40000,20000,Filled,1,-10",
    "2026-11-03 11:00:00,BTCUSDT,USDT-M Futures,Close long,42000,0.5,0,0,0,Canceled,2,0",
    "2026-11-03 13:00:00,BTCUSDT,USDT-M Futures,Close long,40900,0.5,0.5,41000,20500,Filled,3,-10",
  ].join("\n"), { exchange: "bitget", market: "futures" });
  const { trades } = buildRoundTrips(r.fills);
  assert.equal(trades.length, 1);
  near(trades[0].realizedPnl!, 500);
  near(trades[0].fees, 20);
});

test("Bybit's newer closed P&L: time before date, own fee columns, direction worked out", () => {
  const r = read([
    "Market,Order Quantity,Entry Price,Exit Price,cumClosedPzOpenFeeInfo,cumClosedPzTradeFeeInfo,Trade Type,Realized P&L,Trade time",
    "BTCUSDT,0.037,78621.81,81279.07,1.599954,1.654029,Trade,95.064450,12:25 2025-01-05",
    "ETHUSDT,0.825,3409.00,3406.11,1.546834,1.545521,Trade,-5.480838,19:07 2025-02-14",
    "BTCUSDT,0.1,80000,79000,4,4,Trade,92,09:00 2025-03-01",
    "BTCUSDT,0.1,80000,80000,4,4,Trade,-8,10:00 2025-03-01",
  ].join("\n"), { exchange: "bybit", market: "futures" });
  assert.deepEqual(r.missing, []);
  assert.deepEqual(r.trades.map(t => t.direction), ["buy", "buy", "sell"]);
  assert.equal(r.trades[0].timestamp.toISOString(), "2025-01-05T12:25:00.000Z");
  near(r.trades[0].fees, 3.253983);
  assert.ok(Math.abs(r.trades[0].realizedPnl! - r.trades[0].fees - 95.06445) < 0.001);
  assert.ok(Math.abs(r.trades[2].realizedPnl! - r.trades[2].fees - 92) < 0.001);
  assert.deepEqual(r.issues.map(i => i.code), ["side"]);
});
