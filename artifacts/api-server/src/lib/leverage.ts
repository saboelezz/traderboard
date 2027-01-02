import { and, eq, gt, gte, inArray, isNull, or, sql } from "drizzle-orm";
import { db, tradeFillsTable, tradesTable } from "@workspace/db";
import { ExchangeError, bybitAsk, getJson, sign } from "./exchange-fills";
import { isCoinContract } from "./round-trips";
import { storeTrades } from "./trade-store";

/**
 * Binance tells no trade's leverage, only what each pair is set to now. So it is noted while a trade is open or was just
 * made. What a pair was set to before that can't be known, and is never guessed. Bybit tells it once a trade has closed
 * (exchange-fills.ts), so there only open trades need this.
 */
const JUST_NOW = 15 * 60_000;
type Keys = { apiKey: string; apiSecret: string };

/** What each pair is set to, from GET /fapi/v2/account or /dapi/v1/account (5 points each). */
async function settings(k: Keys, url: string, request: typeof fetch): Promise<Map<string, number>> {
  const query = new URLSearchParams({ recvWindow: "10000", timestamp: String(Date.now()) }).toString();
  const { body } = await getJson(request, `${url}?${query}&signature=${sign(k.apiSecret, query)}`, { "X-MBX-APIKEY": k.apiKey });
  if (!Array.isArray(body?.positions)) throw new ExchangeError("exchange_error", String(body?.msg ?? ""));
  return new Map(body.positions.flatMap((p: any) => (Number(p.leverage) >= 1 ? [[String(p.symbol), Number(p.leverage)]] : [])));
}

/** Bybit's open positions, in both coins that USDT and USDC contracts are paid in. */
async function bybitSettings(k: Keys, request: typeof fetch): Promise<Map<string, number>> {
  const lists = await Promise.all(["USDT", "USDC"].map(settleCoin => bybitAsk(k, "/v5/position/list", { category: "linear", settleCoin, limit: "200" }, request)));
  return new Map(lists.flatMap(l => l?.list ?? []).flatMap((p: any) => (Number(p.leverage) >= 1 ? [[String(p.symbol), Number(p.leverage)]] : [])));
}

export async function noteLeverage(userId: string, exchange: "binance" | "bybit", k: Keys, now = Date.now(), request: typeof fetch = fetch): Promise<number> {
  const f = tradeFillsTable, t = tradesTable;
  const rows = await db.select({ id: f.id, symbol: f.symbol }).from(f).where(and(
    eq(f.userId, userId), eq(f.exchange, exchange), eq(f.market, "futures"), isNull(f.leverage),
    or(gt(f.executedAt, new Date(now - JUST_NOW)), sql`exists (${db.select({ one: sql`1` }).from(t).where(and(
      eq(t.userId, userId), eq(t.exchange, exchange), eq(t.instrumentType, "futures"), eq(t.isOpen, true), eq(t.symbol, f.symbol), gte(f.executedAt, t.timestamp),
    ))})`),
  ));
  let noted = 0;
  for (const coin of [false, true]) {
    const mine = rows.filter(r => isCoinContract(exchange, r.symbol) === coin);
    if (!mine.length) continue;
    const set = exchange === "bybit" ? await bybitSettings(k, request) : await settings(k, coin ? "https://dapi.binance.com/dapi/v1/account" : "https://fapi.binance.com/fapi/v2/account", request);
    for (const symbol of new Set(mine.map(r => r.symbol))) {
      const leverage = set.get(symbol), ids = mine.filter(r => r.symbol === symbol).map(r => r.id);
      if (!leverage) continue;
      await db.update(f).set({ leverage }).where(inArray(f.id, ids));
      await storeTrades(userId, { fills: [], trades: [], again: [{ exchange, market: "futures", symbol }] }, true);
      noted += ids.length;
    }
  }
  return noted;
}
