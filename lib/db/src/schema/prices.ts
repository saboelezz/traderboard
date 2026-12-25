import { doublePrecision, bigint, pgTable, primaryKey, text } from "drizzle-orm/pg-core";

/**
 * Hourly closing prices of a coin for one finished month (UTC), as Binance publishes them. The same for every
 * customer and never changing, so each month is read once (artifacts/api-python/traderboard/coin_moves.py).
 */
export const coinMonthsTable = pgTable("coin_months", {
  /** Such as BTCUSDT. */
  pair: text("pair").notNull(),
  /** First moment of the month, in milliseconds. */
  month: bigint("month", { mode: "number" }).notNull(),
  /** One price per hour from that moment; null where Binance has none. Empty when it does not list the coin. */
  closes: doublePrecision("closes").array().notNull(),
}, (t) => [primaryKey({ columns: [t.pair, t.month] })]);
