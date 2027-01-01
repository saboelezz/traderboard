import { pgTable, serial, text, integer, timestamp, uniqueIndex, index, doublePrecision, jsonb } from "drizzle-orm/pg-core";

/** What a customer's MetaTrader account last told us (artifacts/api-server/src/routes/metatrader.ts), in dollars. */
export interface MtAccount {
  at: string;
  /** The broker's server time, in seconds, up to which everything has been sent. 0 while the first history is on its way. */
  until: number;
  mt: 4 | 5;
  /** Without what open trades stand at. */
  balance: number;
  equity: number;
  /** Open trades by their source key: the price now, and the result so far with swap, before fees. */
  open: Record<string, [number, number]>;
}

/** How far reading older trades has come (artifacts/api-server/src/lib/exchange-older.ts). */
export interface LinkHistory {
  /** MetaTrader: one for each account that sends, by its number. */
  [account: `mt:${string}`]: MtAccount | undefined;
  /** The customer chose a start date, so nothing older is wanted. */
  off?: boolean;
  pairs?: { after: string; read: number; total: number; again?: boolean; doneAt?: string };
  files?: Partial<Record<"usdm" | "coinm", { from: number; to: number; id?: string; state: "asked" | "done" | "refused"; trades?: number; /** Ledger: its totals are kept to compare with. Trades: read with rebates apart from fees. */ proof?: boolean; /** Refused: when, and how often. */ at?: string; tries?: number }[]>>;
  filesDone?: boolean;
  /** Yearly files of the futures ledger: funding, transfers, liquidation costs. */
  ledger?: LinkHistory["files"];
  ledgerDone?: boolean;
  /** The ledger and forced closes were read directly up to here. */
  ledgerUntil?: string;
  /** The exchange's own results and fees are kept to compare with (api-python/traderboard/accuracy.py): read directly from here on, on top of the ledger files. */
  proofFrom?: string;
  /** The rules (round-trips.ts, BUILD_RULES) the trades were last built with. After a correction they are built again once. */
  built?: number;
  /** Deposits and withdrawals were read up to here. */
  moneyUntil?: string;
  /** Lists of deposits or withdrawals this key can't read. */
  moneyRefused?: string[];
  /** The last three months were read with COIN-M included. */
  recent?: boolean;
  /** Reading goes back to when Binance opened. Links made before that begin again once. */
  whole?: boolean;
  /** Payments were read with who they went to. Older connections read them again once. */
  details?: boolean;
  /** The last 18 months of payments were read, before the older years. */
  moneyFirst?: boolean;
  /** Convert swaps older than two years were read up to here. */
  convertUntil?: string;
  /** Whether the customer ever opened a margin account. */
  margin?: { cross: boolean; isolated: number };
  /** Margin trades: every pair is asked for once, afterwards the ones with trades (`found`) every hour. */
  marginPairs?: { after: string; read: number; total: number; found: string[]; doneAt?: string; checkedAt?: string };
  /** OKX and KuCoin: the customer wants nothing older than this. */
  from?: string;
  /** OKX: one file for each quarter. `with`: another connection with the same key reads them for this one. */
  okx?: { files: { quarter: string; state: "asked" | "done" | "refused"; at: string; tries: number; lookedAt?: string; trades?: number }[]; markets?: string[]; with?: number; pausedUntil?: string; doneAt?: string; moneyUntil?: string };
  /** KuCoin: read backwards, a week at a time, down to `until`. `symbols` are the pairs (or contracts) found so far. */
  kucoin?: { symbols: string[]; until?: string; trades?: number; doneAt?: string; moneyUntil?: string };
}


/** What is known about a payment, deposit or withdrawal. Email addresses and phone numbers are never kept. */
export interface FlowInfo {
  /** business: paid to a shop or company; person: another customer; gift: a red packet; internal: another account of the same exchange. */
  type?: "business" | "person" | "gift" | "refund" | "internal";
  /** The name the other side shows, or its account number at the exchange. */
  who?: string;
  /** What was paid or received in ordinary money. */
  fiat?: string; fiatAmount?: number; rate?: number;
  /** In the same coin as the amount. */
  fee?: number;
  network?: string; address?: string; method?: string;
}

/**
 * The results and fees of a futures wallet as the exchange's own ledger has them, per day and contract. Only
 * compared with the customer's trades, never shown as trades (artifacts/api-python/traderboard/accuracy.py).
 */
export const ledgerTotalsTable = pgTable("ledger_totals", {
  id: serial("id").primaryKey(),
  userId: text("user_id").notNull(),
  exchange: text("exchange").notNull(),
  wallet: text("wallet").notNull(),
  /** "live", or the start of the yearly file it came from: two of them can share a day. */
  source: text("source").notNull(),
  /** UTC, YYYY-MM-DD. */
  day: text("day").notNull(),
  symbol: text("symbol").notNull(),
  coin: text("coin").notNull(),
  pnl: doublePrecision("pnl").notNull(),
  /** Paid is positive. */
  fee: doublePrecision("fee").notNull(),
  pnlUsd: doublePrecision("pnl_usd").notNull(),
  feeUsd: doublePrecision("fee_usd").notNull(),
}, (t) => [
  uniqueIndex("ledger_totals_key_idx").on(t.userId, t.exchange, t.wallet, t.source, t.day, t.symbol, t.coin),
]);

/**
 * Exchanges a customer connected with a read-only key, so their trades keep arriving by
 * themselves (artifacts/api-server/src/lib/exchange-sync.ts). The key and secret are stored
 * locked with EXCHANGE_KEYS_SECRET (lib/secret-box.ts), never in plain text.
 */
export const exchangeLinksTable = pgTable("exchange_links", {
  id: serial("id").primaryKey(),
  /** Clerk user ID. */
  userId: text("user_id").notNull(),
  exchange: text("exchange").notNull(),
  market: text("market").notNull(),
  apiKey: text("api_key").notNull(),
  apiSecret: text("api_secret").notNull(),
  /** Last four characters of the key, so the customer can tell keys apart. */
  keyEnd: text("key_end").notNull(),
  /** Pairs to read, comma separated; empty means the default list (Binance) or all (Bybit). */
  symbols: text("symbols").notNull().default(""),
  /** Trades up to this time have been read. Null until the first successful read. */
  syncedUntil: timestamp("synced_until", { withTimezone: true }),
  /** When new pairs and swaps were last looked for (Binance spot has no list of them). */
  lookedAt: timestamp("looked_at", { withTimezone: true }),
  lastTryAt: timestamp("last_try_at", { withTimezone: true }),
  lastOkAt: timestamp("last_ok_at", { withTimezone: true }),
  /** "waiting", "ok", or an ExchangeError code such as "bad_key". */
  status: text("status").notNull().default("waiting"),
  /** Trades added or changed by the last successful read. */
  lastAdded: integer("last_added").notNull().default(0),
  history: jsonb("history").$type<LinkHistory>(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  uniqueIndex("exchange_links_user_exchange_market_idx").on(t.userId, t.exchange, t.market),
  index("exchange_links_try_idx").on(t.lastTryAt),
]);

export type ExchangeLink = typeof exchangeLinksTable.$inferSelect;

/**
 * What a connected trading account was worth, one row per account and day (UTC), in dollars. The
 * day's last reading stays. `account` is "all" where the exchange keeps spot and futures together
 * (Bybit, OKX), else "spot" or "futures". Shown only while that account is connected.
 */
export const balanceDaysTable = pgTable("balance_days", {
  id: serial("id").primaryKey(),
  userId: text("user_id").notNull(),
  exchange: text("exchange").notNull(),
  account: text("account").notNull(),
  day: text("day").notNull(),
  total: doublePrecision("total").notNull(),
  coins: jsonb("coins").$type<{ coin: string; amount: number; usd: number }[]>().notNull(),
  /** Coins with no dollar price, not counted in the total. */
  unpriced: jsonb("unpriced").$type<string[]>().notNull().default([]),
  readAt: timestamp("read_at", { withTimezone: true }).notNull(),
  /** From a MetaTrader report, on the day it was saved: the price and the result so far of each open trade, by its key, in dollars before fees. */
  open: jsonb("open").$type<Record<string, [number, number]>>(),
}, (t) => [
  uniqueIndex("balance_days_user_account_day_idx").on(t.userId, t.exchange, t.account, t.day),
]);

/**
 * Money that moved without a trade (artifacts/api-server/src/lib/trade-flows.ts): deposits and
 * withdrawals, moves into and out of the futures wallets, funding, and liquidations.
 */
export const accountFlowsTable = pgTable("account_flows", {
  id: serial("id").primaryKey(),
  userId: text("user_id").notNull(),
  key: text("flow_key").notNull(),
  exchange: text("exchange").notNull(),
  wallet: text("wallet").notNull(),
  at: timestamp("at", { withTimezone: true }).notNull(),
  kind: text("kind").notNull(),
  via: text("via").notNull(),
  coin: text("coin").notNull(),
  amount: doublePrecision("amount").notNull(),
  usd: doublePrecision("usd"),
  symbol: text("symbol"),
  info: jsonb("info").$type<FlowInfo>(),
}, (t) => [
  uniqueIndex("account_flows_user_key_idx").on(t.userId, t.key),
  index("account_flows_user_at_idx").on(t.userId, t.at),
  index("account_flows_user_symbol_idx").on(t.userId, t.symbol),
]);
