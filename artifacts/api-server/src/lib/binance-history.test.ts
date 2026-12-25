import { test } from "node:test";
import assert from "node:assert/strict";
import { deflateRawSync, gzipSync } from "node:zlib";
import { askFile, historyFills, readHistory, takeFile, unpack } from "./binance-history.ts";
import { fetchFills } from "./exchange-fills.ts";

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const fake = (f: (u: URL) => Response) => (async (url: string | URL) => f(new URL(url))) as unknown as typeof fetch;
const k = { apiKey: "k", apiSecret: "s" };
const CSV = `Time(UTC),Symbol,Side,Price,Quantity,Amount,Fee,Realized Profit\n2025-03-01 10:00:00,BTCUSDT,BUY,"80,000",0.1,8000,3.2 USDT,0\n25-03-02 10:00:05,BTCUSDT,SELL,82000,0.1,8200,3.28 USDT,200\n`;

function zip(name: string, text: string): Buffer {
  const data = deflateRawSync(text), n = Buffer.from(name), local = Buffer.alloc(30), dir = Buffer.alloc(46), end = Buffer.alloc(22);
  local.writeUInt32LE(0x04034b50); local.writeUInt16LE(8, 8); local.writeUInt16LE(n.length, 26);
  dir.writeUInt32LE(0x02014b50); dir.writeUInt16LE(8, 10); dir.writeUInt32LE(data.length, 20); dir.writeUInt16LE(n.length, 28);
  end.writeUInt32LE(0x06054b50); end.writeUInt16LE(1, 10); end.writeUInt32LE(30 + n.length + data.length, 16);
  return Buffer.concat([local, n, data, dir, n, end]);
}
function tar(name: string, text: string): Buffer {
  const head = Buffer.alloc(512); head.write(name); head.write(Buffer.byteLength(text).toString(8).padStart(11, "0"), 124); head.write("0", 156); head.write("ustar", 257);
  return Buffer.concat([head, Buffer.from(text), Buffer.alloc(512 - (Buffer.byteLength(text) % 512) + 1024)]);
}

test("a history file is opened whether it is plain, zip, gzip or tar", () => {
  for (const b of [Buffer.from(CSV), zip("a.csv", CSV), gzipSync(CSV), gzipSync(tar("a.csv", CSV))]) assert.equal(unpack(b).trim(), CSV.trim());
});

test("history rows are read with either year format, and a file with unknown columns says so", () => {
  const r = readHistory(CSV, "usdm");
  assert.deepEqual(r.rows.map(x => [x.symbol, x.side, x.price, x.fee, x.feeCoin, x.pnl, new Date(x.time).toISOString()]), [
    ["BTCUSDT", "buy", 80000, 3.2, "USDT", 0, "2025-03-01T10:00:00.000Z"], ["BTCUSDT", "sell", 82000, 3.28, "USDT", 200, "2025-03-02T10:00:05.000Z"]]);
  assert.equal(r.headers, null);
  assert.deepEqual(readHistory("a,b\n1,2\n", "usdm").headers, ["a", "b"]);
  const [c] = readHistory("Time,Symbol,Side,Price,Quantity,Fee,Realized Profit\n2025-03-01 10:00:00,ADAUSD_PERP,SELL,0.5,4,0.1,2\n", "coinm").rows;
  assert.deepEqual([c.quantity, c.fee, c.pnl], [40, 0.05, 1]); // four contracts of 10 dollars; fee and profit were in ADA
});

test("the same trade from the file and from the live list is one trade", async () => {
  const now = Date.parse("2025-03-03T00:00:00Z");
  const live = await fetchFills({ exchange: "binance", market: "futures", ...k, since: new Date(now - 3 * 86_400_000), until: new Date(now), symbols: ["BTCUSDT"] }, fake(() => json([
    { id: 1, time: Date.parse("2025-03-01T10:00:00.450Z"), side: "BUY", positionSide: "BOTH", qty: "0.100", price: "80000.00", commission: "3.2", commissionAsset: "USDT", realizedPnl: "0" }])), now);
  const file = await historyFills(readHistory(CSV, "usdm").rows, fake(() => json({})));
  assert.equal(live.fills[0].key, file.fills[0].key);
});

test("asking for and taking a file: used-up quota is final, a busy Binance is not", async () => {
  assert.equal(await askFile("usdm", 1, 2, k, fake(() => json({ downloadId: "7" }))), "7");
  assert.equal(await askFile("usdm", 1, 2, k, fake(() => json({ code: -4104, msg: "limit" }, 400))), null);
  await assert.rejects(askFile("usdm", 1, 2, k, fake(() => json({ code: -1001, msg: "busy" }, 500))));
  assert.equal(await takeFile("usdm", "7", k, fake(() => json({ status: "processing", url: "", isExpired: null }))), "wait");
  assert.deepEqual(await takeFile("coinm", "7", k, fake(u => u.host === "files.example" ? new Response(zip("a.csv", CSV)) : json({ status: "completed", url: "https://files.example/x", isExpired: false }))), { text: CSV });
});

test("a rebate in a history file is money received, whichever sign the file uses for fees", () => {
  const file = (s: 1 | -1) => "Time,Symbol,Side,Price,Quantity,Fee,Realized Profit\n"
    + `2022-03-16 10:00:00,BTCBUSD,BUY,40000,1,${9.2 * s} BUSD,0\n` + `2022-03-16 10:00:01,BTCBUSD,SELL,40000,1,${-4 * s} BUSD,5\n`.repeat(4) + `2022-03-16 10:00:02,BTCBUSD,BUY,40000,1,${0.02 * s} BNB,0\n`;
  for (const s of [1, -1] as const) assert.deepEqual(readHistory(file(s), "usdm").rows.map(r => r.fee), [9.2, -4, -4, -4, -4, 0.02]);
});
