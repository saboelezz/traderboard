import {
  pgTable,
  serial,
  text,
  timestamp,
  real,
  boolean,
  doublePrecision,
  index,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const tradesTable = pgTable("trades", {
  id: serial("id").primaryKey(),
  /** Clerk user ID. Null only on rows saved before accounts were separated; nobody sees those. */
  userId: text("user_id"),
  timestamp: timestamp("timestamp", { withTimezone: true }).notNull().defaultNow(),
  exchange: text("exchange").notNull().default("manual"),
  instrumentType: text("instrument_type").notNull().default("spot"),
  /** When the position was closed. Null if the source did not provide it. */
  closedAt: timestamp("closed_at", { withTimezone: true }),
  asset: text("asset").notNull(),
  symbol: text("symbol").notNull(),
  direction: text("direction").notNull(),
  positionSize: real("position_size").notNull(),
  /** The size in lots, for MetaTrader trades. `positionSize` is then what makes size × price the amount in dollars. */
  lots: real("lots"),
  entryPrice: real("entry_price").notNull(),
  exitPrice: real("exit_price"),
  fees: real("fees").notNull().default(0),
  fundingRate: real("funding_rate"),
  /** Funding while it was open, in dollars: plus received, minus paid. Already part of realizedPnl. */
  funding: real("funding").notNull().default(0),
  /** The exchange closed it by force, fully or partly. */
  liquidated: boolean("liquidated").notNull().default(false),
  realizedPnl: real("realized_pnl"),
  remarks: text("remarks"),
  /** The trader's own words on this trade: their mood, and whether it was according to plan. Null until they say. */
  mood: text("mood"),
  planFollowed: boolean("plan_followed"),
  leverage: real("leverage").notNull().default(1),
  marginUsed: real("margin_used"),
  isOpen: boolean("is_open").notNull().default(true),
  /** Spot coins that were never sold here: "futures", "sent", "sold" (elsewhere), or "mine": not in the account, but the customer still has them. */
  leftTo: text("left_to"),
  expiry: text("expiry"),
  strikePrice: real("strike_price"),
  optionType: text("option_type"),
  /** Identifies an imported trade, so importing the same file twice adds nothing. Null for trades added by hand. */
  sourceKey: text("source_key"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  index("trades_user_timestamp_idx").on(t.userId, t.timestamp),
  uniqueIndex("trades_user_source_idx").on(t.userId, t.sourceKey),
]);

/**
 * Single buys and sells as the exchange recorded them. Trades are built from these
 * (artifacts/api-server/src/lib/round-trips.ts), so files can overlap or arrive in any order.
 */
export const tradeFillsTable = pgTable("trade_fills", {
  id: serial("id").primaryKey(),
  /** Clerk user ID. */
  userId: text("user_id").notNull(),
  key: text("fill_key").notNull(),
  exchange: text("exchange").notNull(),
  market: text("market").notNull(),
  symbol: text("symbol").notNull(),
  asset: text("asset").notNull(),
  positionSide: text("position_side").notNull().default(""),
  executedAt: timestamp("executed_at", { withTimezone: true }).notNull(),
  side: text("side").notNull(),
  quantity: doublePrecision("quantity").notNull(),
  price: doublePrecision("price").notNull(),
  fee: doublePrecision("fee").notNull().default(0),
  feeInCoin: doublePrecision("fee_in_coin").notNull().default(0),
  pnl: doublePrecision("pnl"),
  closes: boolean("closes").notNull().default(false),
  leverage: doublePrecision("leverage"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  uniqueIndex("trade_fills_user_key_idx").on(t.userId, t.key),
  index("trade_fills_user_symbol_idx").on(t.userId, t.exchange, t.market, t.symbol),
]);

export const insertTradeSchema = createInsertSchema(tradesTable).omit({ id: true, createdAt: true });
export type InsertTrade = z.infer<typeof insertTradeSchema>;
export type Trade = typeof tradesTable.$inferSelect;
export type TradeFill = typeof tradeFillsTable.$inferSelect;
