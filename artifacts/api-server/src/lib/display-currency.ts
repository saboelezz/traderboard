/**
 * Shows every page in the customer's display currency without changing any page's own sums.
 *
 * The site keeps the choice in the "tb_cur" cookie, so every request carries it. For GET requests
 * only (nothing is ever written back converted), a request-scoped store holds that currency, and
 * every select of whole trade rows converts its finished trades as the rows come out of the
 * database: realised P&L, fees and prices, each at the rate of the day the trade closed (UTC),
 * as accounting does (IAS 21); open trades at the day they opened. Position sizes stay in coins.
 * The positions and exchange pages stay in dollars, because they use live dollar prices.
 *
 * If rates can't be read, rows stay in dollars and the reply says so in the
 * "x-display-currency" header (the site shows a note).
 */
import { AsyncLocalStorage } from "node:async_hooks";
import type { Request, Response, NextFunction } from "express";
import { PgSelectBase } from "drizzle-orm/pg-core";
import { tradesTable } from "@workspace/db";
import { CURRENCIES, convertRows, type Row } from "./fx-rates";

interface Ctx { cur: string; res: Response; failed: boolean }
const store = new AsyncLocalStorage<Ctx>();

/** The currency the request asks for, from the "tb_cur" cookie; USD when none or unknown. */
export function requestedCurrency(req: Request): string {
  const m = /(?:^|;\s*)tb_cur=([A-Z]{3})/.exec(req.headers.cookie ?? "");
  return m && CURRENCIES.some(c => c.code === m[1]) ? m[1] : "USD";
}

export function displayCurrency(req: Request, res: Response, next: NextFunction): void {
  const cur = requestedCurrency(req);
  // "x-dollars: 1" asks for stored dollars (the trade edit form).
  const live = /^\/(positions|exchange)/.test(req.path);
  if (req.method !== "GET" || cur === "USD" || live || req.headers["x-dollars"] === "1") { res.setHeader("x-display-currency", "USD"); next(); return; }
  res.setHeader("x-display-currency", cur);
  store.run({ cur, res, failed: false }, next);
}

/** The currency this request's numbers are in. */
export function currentDisplay(): string {
  const ctx = store.getStore();
  return ctx && !ctx.failed ? ctx.cur : "USD";
}

const SIGNS: Record<string, string> = { USD: "$", SAR: "\u20c1", AED: "\u20c3", EUR: "€", TRY: "₺", BRL: "R$", BTC: "₿", ETH: "Ξ" };

/**
 * A signed amount for sentences the server writes, the way the site shows money: cash currencies in
 * whole units, losses in brackets: "$ 12", "($ 1,235)", "12.400 g" (the space never breaks).
 */
export function moneyText(n: number, signed = true): string {
  const cur = currentDisplay();
  const coins: Record<string, number> = { BTC: 6, ETH: 5, BNB: 5, SOL: 4, XAU: 4, GAU: 3 };
  const whole = coins[cur] ?? 0;
  const digits = Math.abs(n).toLocaleString("en-US", { minimumFractionDigits: whole, maximumFractionDigits: whole });
  const text = cur === "GAU" || cur === "XAU" ? `${digits}\u00a0${cur === "GAU" ? "g" : "oz"}` : `${SIGNS[cur] ?? cur}\u00a0${digits}`;
  const zero = Number(digits.replace(/,/g, "")) === 0;
  if (!signed || zero) return text;
  return n < 0 ? `(${text})` : text;
}

let installed = false;
/** Hooks trade selects once at start-up. */
export function installDisplayCurrency(): void {
  if (installed) return;
  installed = true;
  const proto = PgSelectBase.prototype as unknown as { then: (a?: unknown, b?: unknown) => Promise<unknown> };
  const original = proto.then;
  proto.then = function (this: { config?: { table?: unknown; fields?: Record<string, unknown> } }, onOk?: unknown, onErr?: unknown) {
    const ctx = store.getStore();
    // Only whole trade rows (select() with no field list) inside a converting request.
    if (!ctx || this.config?.table !== tradesTable || !this.config?.fields || !("realizedPnl" in this.config.fields)) {
      return original.call(this, onOk, onErr);
    }
    const run = original.call(this).then(async (rows: unknown) => {
      if (Array.isArray(rows) && !ctx.failed) {
        try { await convertRows(rows as Row[], ctx.cur); }
        catch {
          ctx.failed = true;
          if (!ctx.res.headersSent) ctx.res.setHeader("x-display-currency", "USD");
        }
      }
      return rows;
    });
    return run.then(onOk as never, onErr as never);
  };
}
