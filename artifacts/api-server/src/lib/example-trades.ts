/**
 * The example account's trades, payments and balance: invented, but shaped like a real trader's year, with the habits
 * TraderBoard looks for (bigger and quicker trades after a loss, losers held longer than winners,
 * very busy days). Each day is made from its own date alone, so a past day never changes and a
 * new day simply adds to the rest. Pure: lib/example-account.ts stores it.
 */
const MIN = 60_000;
const DAY = 86_400_000;

export interface ExampleTrade {
  key: string; openedAt: Date; closedAt: Date | null; exchange: "binance" | "bybit"; market: "spot" | "futures";
  asset: string; direction: "buy" | "sell"; size: number; entry: number; exit: number | null;
  /** Before fees. */
  gross: number | null; fees: number; leverage: number; tag: string | null;
}
export interface ExampleNote { date: string; mood: string; sleep: string; planFollowed: boolean }
/** Money in (above 0) or out. The names, and the wallet's address, belong to nobody. */
export interface ExampleMove {
  key: string; at: Date; via: "p2p" | "pay" | "card" | "crypto"; coin: string; amount: number; usd: number;
  info: { type?: "business" | "person" | "gift" | "refund" | "internal"; who?: string; fiat?: string; fiatAmount?: number; rate?: number; fee?: number; network?: string; address?: string; method?: string };
}

/** What an account held at the end of a day (UTC), or holds now: a row of balance_days. */
export interface ExampleReading { exchange: "binance" | "bybit"; account: "spot" | "all"; day: string; readAt: Date; total: number; coins: { coin: string; amount: number; usd: number }[] }

const COINS = [["BTC", 75_000], ["ETH", 2_250], ["SOL", 92], ["XRP", 1.35], ["DOGE", 0.088]] as const;
const TAGS = ["Breakout", "Pullback", "Range"];

/** Repeatable random numbers from 0 to 1 for a text. */
export function dice(seed: string): () => number {
  let a = 2166136261;
  for (const c of seed) a = Math.imul(a ^ c.charCodeAt(0), 16777619);
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const round = (n: number, d: number) => Number(n.toFixed(d));
export const isoDay = (ms: number) => new Date(ms).toISOString().slice(0, 10);

/** A calm wave around a usual price, so prices look alive without following any real market. */
export const invented = (base: number, ms: number, swing: number) => base * (1 + swing * Math.sin(ms / DAY / 17) + (swing / 3) * Math.sin(ms / DAY / 3.1));
const priceAt = (base: number, ms: number) => invented(base, ms, 0.09);
const nice = (p: number) => round(p, p > 1000 ? 1 : p > 10 ? 2 : 5);

export function exampleDay(date: string): { trades: ExampleTrade[]; note: ExampleNote | null } {
  const start = Date.parse(`${date}T00:00:00Z`);
  const r = dice(`tb-example:${date}`);
  const between = (a: number, b: number) => a + (b - a) * r();
  const weekend = [0, 6].includes(new Date(start).getUTCDay());
  if (r() > (weekend ? 0.35 : 0.82)) return { trades: [], note: null };

  const busy = r() < 0.14;
  const count = busy ? Math.round(between(6, 9)) : Math.round(between(1, 4));
  let at = start + between(7, 11) * 60 * MIN;
  let lost = false, net = 0, chased = false;
  const trades: ExampleTrade[] = [];
  for (let i = 0; i < count && at < start + 23 * 60 * MIN; i++) {
    const [asset, base] = COINS[Math.floor(r() ** 1.6 * COINS.length)];
    const futures = r() < 0.35;
    const direction = futures && r() < 0.4 ? "sell" : "buy";
    const win = r() < (lost ? 0.42 : busy ? 0.5 : 0.6);
    const notional = between(850, 1150) * (lost ? between(1.5, 2.4) : 1);
    if (lost) chased = true;
    const entry = nice(priceAt(base, at));
    const move = win ? between(0.009, 0.021) : -between(0.008, 0.018);
    const exit = nice(entry * (1 + (direction === "buy" ? move : -move)));
    const size = round(notional / entry, 5);
    const hold = (win ? between(25, 95) : between(110, 300)) * MIN;
    const gross = round((direction === "buy" ? exit - entry : entry - exit) * size, 2);
    const fees = round(notional * (futures ? 0.0011 : 0.002), 2);
    const closedAt = new Date(Math.round(at + hold));
    trades.push({
      key: `example:${date}:${i}`, openedAt: new Date(Math.round(at)), closedAt, asset, direction, size, entry, exit, gross, fees,
      exchange: futures ? "bybit" : "binance", market: futures ? "futures" : "spot", leverage: futures ? 5 : 1,
      tag: r() < 0.75 ? TAGS[Math.floor(r() * TAGS.length)] : null,
    });
    net += gross - fees;
    lost = gross - fees < 0;
    at = closedAt.getTime() + (lost ? between(4, 18) : between(50, 170)) * MIN;
  }
  return { trades, note: noteOf(r, date, net, chased || busy) };
}

/** What the trader wrote about a day, on some of them. */
export function noteOf(r: () => number, date: string, net: number, astray: boolean): ExampleNote | null {
  const noted = r() < 0.45, feel = r(), slept = r();
  const good = net >= 0;
  return noted ? {
    date,
    mood: good ? (feel < 0.5 ? "focused" : feel < 0.8 ? "confident" : "neutral") : feel < 0.45 ? "anxious" : feel < 0.7 ? "distracted" : "neutral",
    sleep: good ? (slept < 0.65 ? "good" : "average") : slept < 0.5 ? "poor" : "average",
    planFollowed: !astray,
  } : null;
}

/** Two trades that are still open: a new one every five days takes the place of the oldest. */
export function exampleOpen(now: Date): ExampleTrade[] {
  const slot = Math.floor(now.getTime() / DAY / 5);
  return [slot - 1, slot].map(k => {
    const openedAt = new Date(k * 5 * DAY);
    const [asset, base] = COINS[k % COINS.length];
    const entry = nice(priceAt(base, openedAt.getTime()));
    return {
      key: `example:open:${k}`, openedAt, closedAt: null, exchange: "binance", market: "spot", asset, direction: "buy",
      size: round(1000 / entry, 5), entry, exit: null, gross: null, fees: 1, leverage: 1, tag: TAGS[k % TAGS.length],
    };
  });
}

/** A month of payments: coins bought for cash at its start, then what goes to people, to shops and to the trader's own wallet. */
export function exampleMonth(month: string): ExampleMove[] {
  const start = Date.parse(`${month}-01T00:00:00Z`), r = dice(`tb-example-money:${month}`);
  const between = (a: number, b: number) => a + (b - a) * r(), pick = <T,>(xs: readonly T[]) => xs[Math.floor(r() * xs.length)], fives = (n: number) => Math.round(n / 5) * 5;
  const moves: ExampleMove[] = [];
  /** `day` is the first of the month plus so many days; no month is shorter than 28. */
  const add = (day: number, via: ExampleMove["via"], amount: number, info: ExampleMove["info"], coin = "USDT") => {
    const at = start + Math.floor(day) * DAY + between(8, 21) * 60 * MIN;
    moves.push({ key: `example:money:${month}:${moves.length}`, at: new Date(Math.round(at)), via, coin, amount, usd: coin === "BTC" ? round(amount * priceAt(COINS[0][1], at), 2) : amount, info });
  };
  const cash = (coins: number, low: number, high: number) => { const rate = round(between(low, high), 3); return { fiat: "SAR", rate, fiatAmount: round(coins * rate, 2) }; };

  const bought = fives(between(450, 900));
  add(between(0, 4), "p2p", bought, { who: pick(["oasis_desk", "palm_trade", "north_star"]), ...cash(bought, 3.76, 3.79), method: "BANK" });
  if (r() < 0.4) { const n = fives(between(200, 450)); add(between(8, 13), "card", n, { ...cash(n, 3.84, 3.88), method: "Card" }); }
  for (let i = r() < 0.5 ? 2 : 1; i > 0; i--) add(between(i * 9, i * 9 + 6), "pay", -fives(between(110, 230)), { type: "person", who: "Lina" });
  if (r() < 0.6) add(between(3, 26), "pay", -fives(between(20, 90)), { type: "person", who: "Adam" });
  if (r() < 0.5) add(between(3, 26), "pay", -fives(between(15, 60)), { type: "person", who: "Omar" });
  if (r() < 0.45) add(between(3, 26), "pay", fives(between(40, 180)), { type: "person", who: "Omar" });
  if (r() < 0.75) {
    const shop = pick(["Example Travel", "Example Phones", "Example Books"]), day = between(4, 20), paid = round(between(12, 130), 2);
    add(day, "pay", -paid, { type: "business", who: shop });
    if (r() < 0.12) add(day + 5, "pay", paid, { type: "refund", who: shop });
  }
  if (r() < 0.55) {
    const bitcoin = r() < 0.3, own = "0xExample000000000000000000000000Wallet";
    if (bitcoin) add(between(12, 27), "crypto", -round(between(0.003, 0.007), 5), { network: "BTC", address: own.replace("0x", "bc1"), fee: 0.00002 }, "BTC");
    else add(between(12, 27), "crypto", -(fives(between(200, 550)) + 1), { network: "TRX", address: own, fee: 1 });
  }
  if (r() < 0.35) { const n = fives(between(150, 400)); add(between(18, 27), "p2p", -n, { who: pick(["oasis_desk", "palm_trade"]), ...cash(n, 3.71, 3.74), method: "BANK" }); }
  if (r() < 0.12) add(between(5, 25), "pay", fives(between(5, 20)), { type: "gift", who: "Lina" });
  return moves;
}

/** The payments up to `now`, a year of them unless asked from another moment. */
export function exampleMoney(now: Date, from = now.getTime() - 365 * DAY): ExampleMove[] {
  const moves: ExampleMove[] = [];
  for (let d = new Date(`${isoDay(from).slice(0, 7)}-01T00:00:00Z`); d <= now; d.setUTCMonth(d.getUTCMonth() + 1)) moves.push(...exampleMonth(isoDay(d.getTime()).slice(0, 7)));
  return moves.filter(m => m.at.getTime() > from && m.at <= now);
}

/** What the example pays to run its trading: subscriptions and a few things bought in the last year. */
export interface ExampleExpense { name: string; category: string; amount: number; repeats: string; firstDay: string; lastDay: string | null }
export function exampleExpenses(now: Date): ExampleExpense[] {
  const on = (months: number, day: number) => isoDay(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - months, day));
  return [
    { name: "Charting tool", category: "subscriptions", amount: 14.95, repeats: "monthly", firstDay: on(11, 5), lastDay: null },
    { name: "Trading server", category: "services", amount: 8.99, repeats: "monthly", firstDay: on(8, 12), lastDay: null },
    { name: "Market data", category: "data", amount: 29, repeats: "monthly", firstDay: on(10, 20), lastDay: on(4, 20) },
    { name: "Weekly research letter", category: "data", amount: 3, repeats: "weekly", firstDay: on(5, 3), lastDay: null },
    { name: "Second screen", category: "hardware", amount: 189, repeats: "once", firstDay: on(7, 18), lastDay: null },
    { name: "Risk course", category: "education", amount: 120, repeats: "once", firstDay: on(9, 9), lastDay: null },
    { name: "Accountant", category: "services", amount: 90, repeats: "yearly", firstDay: on(3, 15), lastDay: null },
  ];
}

/** Everything in the account at `now`: a year of finished trades, the open ones, and notes on past days. */
export function exampleYear(now: Date, days = 365): { trades: ExampleTrade[]; notes: ExampleNote[] } {
  const trades = exampleOpen(now), notes: ExampleNote[] = [];
  for (let back = days; back >= 0; back--) {
    const day = exampleDay(isoDay(now.getTime() - back * DAY));
    trades.push(...day.trades.filter(t => t.closedAt! <= now));
    if (day.note && back > 0) notes.push(day.note);
  }
  return { trades, notes };
}

/** The balance is added up from this day on, however long ago it is, so a past day stays as it was. */
const FIRST = Date.parse("2025-01-01T00:00:00Z");
/** What was there that day: enough to pay for every trade, and some coins that are simply kept. */
const OPENING = { binance: [["USDT", 5_000], ["BTC", 0.06], ["ETH", 0.9]], bybit: [["USDT", 1_500]] } as const;

/**
 * What the example's accounts held at the end of each day, from its own trades and payments, so that every change has its
 * reason. A spot trade pays half its fee at each end; api-python/traderboard/holdings.py (`sides_of`) counts it the same way.
 */
export function exampleBalance(now: Date, days = 365): ExampleReading[] {
  type Step = { at: number; exchange: ExampleReading["exchange"]; coin: string; amount: number };
  const steps: Step[] = exampleMoney(now, FIRST).map(m => ({ at: m.at.getTime(), exchange: "binance", coin: m.coin, amount: m.amount }));
  for (const t of exampleYear(now, Math.floor((now.getTime() - FIRST) / DAY)).trades) {
    const opened = t.openedAt.getTime(), closed = t.closedAt?.getTime();
    if (t.market === "futures") { if (closed) steps.push({ at: closed, exchange: t.exchange, coin: "USDT", amount: t.gross! - t.fees }); continue; }
    const change = (at: number, size: number, price: number, fee: number) => steps.push({ at, exchange: t.exchange, coin: t.asset, amount: size }, { at, exchange: t.exchange, coin: "USDT", amount: -size * price - fee });
    change(opened, t.size, t.entry, closed ? t.fees / 2 : t.fees);
    if (closed) change(closed, -t.size, t.exit!, t.fees / 2);
  }
  steps.sort((a, b) => a.at - b.at);

  const usual = new Map<string, number>(COINS), held = { binance: new Map<string, number>(OPENING.binance), bybit: new Map<string, number>(OPENING.bybit) };
  const readings: ExampleReading[] = [], since = Math.max(FIRST, Date.parse(isoDay(now.getTime() - days * DAY)));
  for (let start = since, i = 0; start <= now.getTime(); start += DAY) {
    const at = Math.min(start + DAY - 1, now.getTime());
    for (; i < steps.length && steps[i].at <= at; i++) { const s = steps[i], h = held[s.exchange]; h.set(s.coin, (h.get(s.coin) ?? 0) + s.amount); }
    for (const [exchange, account] of [["binance", "spot"], ["bybit", "all"]] as const) {
      const coins = [...held[exchange]].filter(([, n]) => Math.abs(n) > 1e-7).map(([coin, n]) => ({ coin, amount: round(n, 8), usd: n * (coin === "USDT" ? 1 : priceAt(usual.get(coin)!, at)) }));
      readings.push({ exchange, account, day: isoDay(start), readAt: new Date(at), total: coins.reduce((sum, c) => sum + c.usd, 0), coins });
    }
  }
  return readings;
}

/** The only addresses the example answers here (those moved to Python have their own list: their routes use `viewer`). Everything else (admin, exchange links) needs a sign-in. */
const OPEN_TO_ALL = /^\/(data-health|tba)(\/|$)/;

export type ExampleAnswer = "no" | "yes" | "read_only" | "sign_in";
/** The example accounts by what the "x-example" header asks for: coins on exchanges, currencies and gold on MetaTrader, or one trader with both. */
export const EXAMPLES: Record<string, string> = { "1": "example", mt: "example-mt", both: "example-both" };
export const isExample = (user: string) => Object.values(EXAMPLES).includes(user);
/** What to do with a request, from its header, method and path. */
export function exampleAnswer(header: unknown, method: string, path: string): ExampleAnswer {
  if (typeof header !== "string" || !Object.hasOwn(EXAMPLES, header)) return "no";
  if (method !== "GET") return "read_only";
  return OPEN_TO_ALL.test(path) ? "yes" : "sign_in";
}
