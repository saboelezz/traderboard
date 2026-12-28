/**
 * The MetaTrader example: an invented year of currency and gold trades, with the same habits as the other example
 * (lib/example-trades.ts). It is written as a MetaTrader 5 report and read back by the reader customers' own files go
 * through (lib/metatrader-report.ts), so it shows exactly what they would get. Each day is made from its own date alone.
 */
import { dice, invented, isoDay, noteOf, round, type ExampleExpense, type ExampleNote } from "./example-trades.ts";
import { readMtReport } from "./metatrader-report.ts";
import type { TradeDraft } from "./round-trips.ts";

const MIN = 60_000, HOUR = 60 * MIN, DAY = 24 * HOUR;
/** Symbol, usual price, decimals, how far the invented price swings, lots of a usual trade, and what one lot is. */
const MARKETS = [["EURUSD", 1.07, 5, 0.02, 0.2, 100_000], ["XAUUSD", 3_600, 2, 0.05, 0.06, 100], ["GBPUSD", 1.27, 5, 0.02, 0.17, 100_000], ["USDJPY", 152, 3, 0.02, 0.22, 100_000]] as const;
const TAGS = ["London open", "Pullback", "News"];
const ZONE = "Europe/Athens"; // the server time most brokers use

/** One position as the report lists it. Times are the broker's server time, kept as if they were UTC. */
export interface MtRow { ticket: number; openedAt: number; closedAt: number | null; symbol: string; type: "buy" | "sell"; lots: number; entry: number; exit: number; commission: number; profit: number; digits: number; tag: string | null }

type Pick = (typeof MARKETS)[number];
function row(ticket: number, [symbol, base, digits, swing, , lot]: Pick, openedAt: number, closedAt: number | null, type: MtRow["type"], lots: number, move: number, tag: string | null): MtRow {
  const entry = round(invented(base, openedAt, swing), digits), way = type === "buy" ? 1 : -1, exit = round(entry * (1 + way * move), digits);
  const profit = round(((exit - entry) * way * lots * lot) / (symbol.endsWith("USD") ? 1 : exit), 2);
  return { ticket, openedAt, closedAt, symbol, type, lots, entry, exit, commission: -round(lots * (closedAt ? 7 : 3.5), 2), profit, digits, tag };
}

/** A day's trades and note. Currency markets are closed at the weekend. */
export function forexDay(date: string): { rows: MtRow[]; note: ExampleNote | null } {
  const start = Date.parse(`${date}T00:00:00Z`), r = dice(`tb-example-mt:${date}`), between = (a: number, b: number) => a + (b - a) * r();
  // Closed at weekends, on Christmas and on New Year's Day, like the market.
  if ([0, 6].includes(new Date(start).getUTCDay()) || /-(12-25|01-01)$/.test(date) || r() > 0.86) return { rows: [], note: null };
  const busy = r() < 0.13, count = Math.round(busy ? between(6, 9) : between(1, 4)), rows: MtRow[] = [];
  let at = start + between(9.5, 13) * HOUR, lost = false, chased = false, net = 0;
  // The last one still closes before the week ends.
  for (let i = 0; i < count && at < start + 18 * HOUR; i++) {
    const market = MARKETS[Math.floor(r() ** 1.4 * MARKETS.length)], win = r() < (lost ? 0.42 : busy ? 0.5 : 0.6);
    const lots = Math.max(0.01, round(market[4] * between(0.85, 1.15) * (lost ? between(1.6, 2.4) : 1), 2));
    if (lost) chased = true;
    const type = r() < 0.55 ? "buy" : "sell", move = win ? between(0.0024, 0.0056) : -between(0.0021, 0.0048), hold = (win ? between(25, 95) : between(110, 300)) * MIN;
    const one = row(Math.round(start / DAY) * 100 + i, market, Math.round(at / 1000) * 1000, Math.round((at + hold) / 1000) * 1000, type, lots, move, r() < 0.75 ? TAGS[Math.floor(r() * TAGS.length)] : null);
    rows.push(one);
    net += one.profit + one.commission;
    lost = one.profit + one.commission < 0;
    at = one.closedAt! + (lost ? between(4, 18) : between(50, 170)) * MIN;
  }
  return { rows, note: noteOf(r, date, net, chased || busy) };
}

/** Two positions that are still open: a new one every Monday takes the place of the oldest. */
function forexOpen(now: number): MtRow[] {
  const monday = Date.parse("2025-01-06T10:00:00Z"), week = Math.floor((now - monday) / (7 * DAY));
  return [week - 1, week].map(k => {
    const market = MARKETS[k % MARKETS.length], openedAt = monday + k * 7 * DAY;
    return row(Math.round(openedAt / DAY) * 100 + 99, market, openedAt, null, "buy", market[4], 0.003, TAGS[k % TAGS.length]);
  });
}

/** The rows as MetaTrader 5 writes them: History → Report → HTML. The sample report on My Data (trader-behavior/public/samples) is a few weeks of them. */
export function mtReport(rows: MtRow[]): string {
  const time = (ms: number) => new Date(ms).toISOString().slice(0, 19).replaceAll("-", ".").replace("T", " "), money = (n: number) => n.toFixed(2);
  const line = (cells: (string | number)[], tag = "td") => `<tr>${cells.map(c => `<${tag}>${c}</${tag}>`).join("")}</tr>`, title = (text: string) => `<tr><th colspan="13"><b>${text}</b></th></tr>`;
  const list = (open: boolean) => rows.filter(x => !x.closedAt === open).map(x => line([
    time(x.openedAt), x.ticket, x.symbol, x.type, x.lots.toFixed(2), x.entry.toFixed(x.digits), "", "", ...(open ? [] : [time(x.closedAt!)]), x.exit.toFixed(x.digits), money(x.commission), "0.00", money(x.profit)]));
  const heads = (open: boolean) => line(["Time", "Position", "Symbol", "Type", "Volume", "Price", "S / L", "T / P", ...(open ? [] : ["Time"]), "Price", "Commission", "Swap", "Profit"], "th");
  return [
    "<!DOCTYPE html>", '<html><head><meta charset="utf-8"><title>Trade History Report</title></head><body><table>',
    title("Trade History Report"), title("Name: Example Trader"), title("Account: 10000001 (USD, Example-Server, demo, Hedge)"),
    title("Positions"), heads(false), ...list(false), title("Open Positions"), heads(true), ...list(true), "</table></body></html>",
  ].join("\n");
}

export function forexYear(now: Date, days = 365): { trades: (TradeDraft & { tag: string | null })[]; notes: ExampleNote[] } {
  const all = Array.from({ length: days + 1 }, (_, back) => forexDay(isoDay(now.getTime() - back * DAY)));
  const rows = [...forexOpen(now.getTime()), ...all.flatMap(d => d.rows)], tags = new Map(rows.map(x => [`MT5 ticket ${x.ticket}`, x.tag]));
  const trades = readMtReport(mtReport(rows), ZONE).trades.filter(t => (t.closedAt ?? t.timestamp) <= now).map(t => ({ ...t, tag: tags.get(t.remarks!) ?? null }));
  return { trades, notes: all.slice(1).flatMap(d => d.note ?? []) };
}

export function forexExpenses(now: Date): ExampleExpense[] {
  const on = (months: number, day: number) => isoDay(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - months, day));
  return [
    { name: "Trading server", category: "services", amount: 11.99, repeats: "monthly", firstDay: on(11, 8), lastDay: null },
    { name: "News calendar", category: "data", amount: 9, repeats: "monthly", firstDay: on(6, 2), lastDay: null },
    { name: "Risk course", category: "education", amount: 120, repeats: "once", firstDay: on(9, 9), lastDay: null },
  ];
}
