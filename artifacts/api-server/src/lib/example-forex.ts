/**
 * The MetaTrader example: an invented account that trades currencies, gold and an index, with the same habits as the other
 * example (lib/example-trades.ts). It is written as a MetaTrader 5 report and read back by the reader customers' own files go
 * through (lib/metatrader-report.ts), so it shows exactly what they would get. Each day is made from its own date alone.
 */
import { dice, invented, isoDay, noteOf, round, type ExampleExpense, type ExampleNote, type ExampleReading } from "./example-trades.ts";
import { flowsInDollars, readMtReport } from "./metatrader-report.ts";
import type { TradeDraft } from "./round-trips.ts";
import type { Flow } from "./trade-flows.ts";
import { wallToUtc } from "./user-time.ts";

const MIN = 60_000, HOUR = 60 * MIN, DAY = 24 * HOUR, WEEK = 7 * DAY;
/** Symbol, usual price, decimals, how far the invented price swings, lots of a usual trade, what one lot is, and the commission of a lot. */
const MARKETS = [
  ["EURUSD", 1.07, 5, 0.02, 0.2, 100_000, 7], ["XAUUSD", 3_600, 2, 0.05, 0.06, 100, 7], ["GBPUSD", 1.27, 5, 0.02, 0.17, 100_000, 7], ["US500", 5_900, 1, 0.03, 3.6, 1, 0],
  ["USDJPY", 152, 3, 0.02, 0.22, 100_000, 7], ["AUDUSD", 0.655, 5, 0.02, 0.32, 100_000, 7], ["USDCAD", 1.385, 5, 0.015, 0.21, 100_000, 7],
] as const;
const TAGS = ["London open", "Pullback", "News"];
const ZONE = "Europe/Athens"; // the server time most brokers use
/** The account begins on this day, however long ago it is, so its balance on a past day stays as it was. */
const FIRST = Date.parse("2025-01-02T00:00:00Z");

/** One position as the report lists it. Times are the broker's server time, kept as if they were UTC. */
export interface MtRow { ticket: number; openedAt: number; closedAt: number | null; symbol: string; type: "buy" | "sell"; lots: number; entry: number; exit: number; commission: number; swap: number; profit: number; digits: number; tag: string | null }
/** Money paid in (above 0) or taken out. */
export interface MtPaid { ticket: number; at: number; amount: number }
export interface MtBook { rows: MtRow[]; paid: MtPaid[]; /** When it was saved, in server time. */ at: number }

type Pick = (typeof MARKETS)[number];
function row(ticket: number, [symbol, base, digits, swing, , lot, fee]: Pick, openedAt: number, closedAt: number | null, type: MtRow["type"], lots: number, move: number, tag: string | null): MtRow {
  const entry = round(invented(base, openedAt, swing), digits), way = type === "buy" ? 1 : -1, exit = round(entry * (1 + way * move), digits), quote = symbol.endsWith("USD") || symbol === "US500" ? 1 : exit;
  const profit = round(((exit - entry) * way * lots * lot) / quote, 2), nights = closedAt ? Math.floor(closedAt / DAY) - Math.floor(openedAt / DAY) : 0;
  return { ticket, openedAt, closedAt, symbol, type, lots, entry, exit, commission: closedAt ? 0 - round(lots * fee, 2) : 0, swap: round((nights * lots * lot * entry * (type === "buy" ? -0.00006 : 0.00001)) / quote, 2), profit, digits, tag };
}

/** A day's trades and note. Currency markets are closed at the weekend. */
export function forexDay(date: string): { rows: MtRow[]; note: ExampleNote | null } {
  const start = Date.parse(`${date}T00:00:00Z`), weekday = new Date(start).getUTCDay(), r = dice(`tb-example-mt831:${date}`), between = (a: number, b: number) => a + (b - a) * r();
  // Closed at weekends, on Christmas and on New Year's Day, like the market.
  if ([0, 6].includes(weekday) || /-(12-25|01-01)$/.test(date) || r() > 0.86) return { rows: [], note: null };
  const busy = r() < 0.13, count = Math.round(busy ? between(6, 9) : between(1, 4)), rows: MtRow[] = [];
  let at = start + between(9.5, 13) * HOUR, lost = false, chased = false, net = 0;
  // The last one still closes before the week ends.
  for (let i = 0; i < count && at < start + 18 * HOUR; i++) {
    const market = MARKETS[Math.floor(r() ** 1.5 * MARKETS.length)], win = r() < (lost ? 0.43 : busy ? 0.5 : 0.58), type = r() < 0.55 ? "buy" : "sell";
    const lots = Math.max(0.01, round(market[4] * between(0.85, 1.15) * (lost ? between(1.6, 2.4) : 1), 2));
    if (lost) chased = true;
    // Some are kept for a day or two; most are over within hours, the losers later than the winners.
    const long = weekday < 4 && r() < 0.1, move = (win ? between(0.0024, 0.0056) : -between(0.0021, 0.0048)) * (long ? 1.8 : 1);
    const hold = long ? between(18, 40) * HOUR : win ? (7 + 300 * r() ** 2.4) * MIN : (12 + 470 * r() ** 1.4) * MIN;
    const closed = weekday === 5 ? Math.min(at + hold, start + 23.5 * HOUR) : at + hold;
    const one = row(Math.round(start / DAY) * 100 + i, market, Math.round(at / 1000) * 1000, Math.round(closed / 1000) * 1000, type, lots, move, r() < 0.75 ? TAGS[Math.floor(r() * TAGS.length)] : null);
    rows.push(one);
    if (long) break;
    net += one.profit + one.commission;
    lost = one.profit + one.commission < 0;
    at = one.closedAt! + (lost ? between(4, 18) : between(50, 170)) * MIN;
  }
  return { rows, note: noteOf(r, date, net, chased || busy) };
}

/** A smaller position is opened every Monday and kept for days: a winner for eight, a loser for seventeen. So one or two are always open. */
function weekly(monday: number, now: number): MtRow {
  const day = Math.round(monday / DAY), r = dice(`tb-example-mt831:week:${day}`), market = MARKETS[(day / 7) % MARKETS.length | 0], win = r() < 0.56, goal = win ? 0.007 + 0.009 * r() : -0.005 - 0.006 * r();
  const openedAt = monday + 10 * HOUR + Math.floor(r() * 90) * MIN, held = (win ? 8 : 17) * DAY + 3 * HOUR, gone = Math.min(1, (now - openedAt) / held), done = gone === 1;
  const move = goal * gone + (done ? 0 : 0.0025 * Math.sin(gone * 9 + day)); // on its way there it goes up and down
  return row(day * 100 + 99, market, openedAt, done ? openedAt + held : null, r() < 0.7 ? "buy" : "sell", round(market[4] * 0.6, 2), move, TAGS[day % TAGS.length]);
}

/** The account as its MetaTrader would list it at a moment (server time): profit is taken out at the end of a good month, and money put in after a bad one. */
export function forexBook(now: number): MtBook & { notes: ExampleNote[] } {
  const all = Array.from({ length: Math.floor((now - FIRST) / DAY) + 1 }, (_, i) => forexDay(isoDay(FIRST + i * DAY))), weeks: MtRow[] = [];
  for (let monday = FIRST + 4 * DAY; monday + 12 * HOUR <= now; monday += WEEK) weeks.push(weekly(monday, now));
  const rows = [...weeks, ...all.flatMap(d => d.rows).filter(x => x.closedAt! <= now)], closed = rows.filter(x => x.closedAt).sort((a, b) => a.closedAt! - b.closedAt!);
  const paid: MtPaid[] = [];
  let held = 0, i = 0;
  const pay = (at: number, amount: number) => { if (amount && at <= now) { paid.push({ ticket: Math.round(Math.floor(at / DAY) * 100 + 98), at, amount }); held += amount; } };
  pay(FIRST + 8.5 * HOUR, 10_000);
  for (let m = 0; ; m++) {
    const month = Date.UTC(2025, m, 1), r = dice(`tb-example-mt831:money:${isoDay(month)}`), fifties = (n: number) => Math.round(n / 50) * 50;
    // Payments arrive on working days.
    const on = (day: number, hour: number) => { const at = month + (day - 1) * DAY, w = new Date(at).getUTCDay(); return at + (w === 6 ? 2 : w === 0 ? 1 : 0) * DAY + (hour + r()) * HOUR; };
    if (month > now) break;
    for (const [at, amount] of [[on(4, 9), () => (held < 8_500 ? fifties(10_000 - held) : m && r() < 0.35 ? fifties(200 + 400 * r()) : 0)], [on(26, 15), () => (held > 10_900 ? -fifties((held - 10_000) * (0.45 + 0.35 * r())) : 0)]] as const) {
      for (; i < closed.length && closed[i].closedAt! <= at; i++) held += closed[i].profit + closed[i].commission + closed[i].swap;
      pay(at, amount());
    }
  }
  return { rows, paid, at: now, notes: all.slice(0, -1).flatMap(d => d.note ?? []) };
}

/** The account as MetaTrader 5 writes it: History → Report → HTML. The sample report on My Data (trader-behavior/public/samples) is a few weeks of it. */
export function mtReport({ rows, paid, at }: MtBook): string {
  const time = (ms: number) => new Date(ms).toISOString().slice(0, 19).replaceAll("-", ".").replace("T", " "), money = (n: number) => n.toFixed(2);
  const line = (cells: (string | number)[], tag = "td") => `<tr>${cells.map(c => `<${tag}>${c}</${tag}>`).join("")}</tr>`, title = (text: string) => `<tr><th colspan="13"><b>${text}</b></th></tr>`;
  const list = (open: boolean) => rows.filter(x => !x.closedAt === open).map(x => line([
    time(x.openedAt), x.ticket, x.symbol, x.type, x.lots.toFixed(2), x.entry.toFixed(x.digits), "", "", ...(open ? [] : [time(x.closedAt!)]), x.exit.toFixed(x.digits), money(x.commission), money(x.swap), money(x.profit)]));
  const heads = (open: boolean) => line(["Time", "Position", "Symbol", "Type", "Volume", "Price", "S / L", "T / P", ...(open ? [] : ["Time"]), "Price", "Commission", "Swap", "Profit"], "th");
  const deals = [
    ...paid.map(p => ({ at: p.at, id: p.ticket * 10, cells: ["", "balance", "", "", "", ""], commission: 0, swap: 0, profit: p.amount, note: p.amount > 0 ? "Deposit" : "Withdrawal" })),
    ...rows.flatMap(x => {
      const side = (way: MtRow["type"], out: boolean, price: number) => ({ at: out ? x.closedAt! : x.openedAt, id: x.ticket * 10 + (out ? 2 : 1), cells: [x.symbol, way, out ? "out" : "in", x.lots.toFixed(2), price.toFixed(x.digits), String(x.ticket)],
        commission: out ? x.commission : 0, swap: out ? x.swap : 0, profit: out ? x.profit : 0, note: "" });
      return [side(x.type, false, x.entry), ...(x.closedAt ? [side(x.type === "buy" ? "sell" : "buy", true, x.exit)] : [])];
    }),
  ].sort((a, b) => a.at - b.at);
  let held = 0;
  const book = deals.map(d => { held = round(held + d.commission + d.swap + d.profit, 2); return line([time(d.at), d.id, ...d.cells, money(d.commission), "0.00", money(d.swap), money(d.profit), money(held), d.note]); });
  const floating = rows.reduce((sum, x) => sum + (x.closedAt ? 0 : x.profit), 0);
  return [
    "<!DOCTYPE html>", '<html><head><meta charset="utf-8"><title>Trade History Report</title></head><body><table>',
    title("Trade History Report"), title("Name: Example Trader"), title("Account: 10000002 (USD, Example-Server, demo, Hedge)"), title(`Date: ${time(at).slice(0, 16)}`),
    title("Positions"), heads(false), ...list(false), title("Open Positions"), heads(true), ...list(true),
    title("Deals"), line(["Time", "Deal", "Symbol", "Type", "Direction", "Volume", "Price", "Order", "Commission", "Fee", "Swap", "Profit", "Balance", "Comment"], "th"), ...book,
    line(["Balance:", money(held), "Credit Facility:", "0.00", "Floating P/L:", money(floating), "Equity:", money(held + floating)]), "</table></body></html>",
  ].join("\n");
}

/** The balance at the end of a day, and on the newest one what open trades stand at. */
export type MtReading = Omit<ExampleReading, "exchange" | "account"> & { exchange: string; account: string; open?: Record<string, [number, number]> | null };
export function forexYear(now: Date, days = 365): { trades: (TradeDraft & { tag: string | null })[]; notes: ExampleNote[]; moves: Flow[]; readings: MtReading[] } {
  const book = forexBook(now.getTime() * 2 - wallToUtc(now.getTime(), ZONE)), tags = new Map(book.rows.map(x => [`MT5 ticket ${x.ticket}`, x.tag]));
  const report = readMtReport(mtReport(book), ZONE, now.getTime()), since = isoDay(now.getTime() - days * DAY);
  return {
    trades: report.trades.filter(t => isoDay((t.closedAt ?? t.timestamp).getTime()) >= since).map(t => ({ ...t, tag: tags.get(t.remarks!) ?? null })),
    notes: book.notes.filter(n => n.date >= since),
    moves: flowsInDollars(report.flows, "USD", () => 1).filter(m => isoDay(m.at.getTime()) >= since),
    readings: report.days!.filter(d => d.day >= since).map(d => ({ exchange: "metatrader", account: report.account!, day: d.day, readAt: d.at, total: d.equity, coins: [{ coin: "USD", amount: d.balance, usd: d.balance }], open: d === report.days!.at(-1) ? report.open : null })),
  };
}

export function forexExpenses(now: Date): ExampleExpense[] {
  const on = (months: number, day: number) => isoDay(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - months, day));
  return [
    { name: "Trading server", category: "services", amount: 11.99, repeats: "monthly", firstDay: on(11, 8), lastDay: null },
    { name: "News calendar", category: "data", amount: 9, repeats: "monthly", firstDay: on(6, 2), lastDay: null },
    { name: "Risk course", category: "education", amount: 120, repeats: "once", firstDay: on(9, 9), lastDay: null },
  ];
}
