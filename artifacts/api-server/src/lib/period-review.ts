/**
 * The review of one period (a week, month, quarter or any dates): what the trader did,
 * how it went, and how it relates to the days they noted their mood, sleep and plan.
 *
 * It describes the period; it does not claim a lasting habit. That needs more trades and
 * is the job of behavior-evidence.ts. Every pattern is measured against the trader's own
 * trades, never against a fixed rule, and each one is a behaviour studied in the literature
 * (see docs/BEHAVIOR_METHOD.md, "Period review"):
 *  - quick_after_loss: trading again soon after a loss (break-even effect, Thaler & Johnson 1990)
 *  - bigger_after_loss: larger positions after a loss (same; also Coval & Shumway 2005)
 *  - held_losers: keeping losing trades open longer (disposition effect, Shefrin & Statman 1985; Odean 1998)
 *  - busy_days: many more trades than usual in a day (overtrading, Barber & Odean 2000)
 *  - late_night: trades opened between midnight and 6 am (sleep loss and risky choices, Killgore et al. 2006)
 */

export interface ReviewTrade {
  openedAt: Date;
  closedAt: Date | null;
  /** Entry price x quantity. */
  notional: number;
  /** Result after fees. Null while the trade is open. */
  net: number | null;
}

export interface ReviewNote {
  date: string;
  mood: string | null;
  sleep: string | null;
  planFollowed: boolean | null;
}

export interface ReviewClock {
  day(d: Date): string;
  hour(d: Date): number;
  /** 0 = Sunday. */
  weekday(d: Date): number;
}

export type PatternId = "quick_after_loss" | "bigger_after_loss" | "held_losers" | "busy_days" | "late_night";

export interface Pattern {
  id: PatternId;
  /** Finished trades that show the pattern. */
  trades: number;
  net: number;
  avgNet: number | null;
  winRate: number | null;
  /** The period's other finished trades. */
  others: number;
  otherAvgNet: number | null;
  otherWinRate: number | null;
  /** Both groups have enough trades to set side by side. */
  comparable: boolean;
  /** Plain numbers behind the rule, for the sentence on the page. */
  detail: Record<string, number | null>;
}

export interface Totals {
  trades: number; finished: number; open: number; wins: number; losses: number;
  gross: number | null; fees: number; net: number; winRate: number | null; tradingDays: number;
}

export interface DayRow {
  date: string; weekday: number; trades: number; finished: number; wins: number; losses: number;
  net: number; fees: number; patterns: PatternId[];
  mood: string | null; sleep: string | null; planFollowed: boolean | null; noted: boolean;
}

export interface Group { key: string; days: number; net: number; avgNet: number }

export const QUICK_MINUTES = 30;
export const BIGGER_SIZE = 1.5;
export const HELD_TIMES = 2;
export const BUSY_TIMES = 2;
export const BUSY_MIN = 3;
export const NIGHT_HOURS = [0, 1, 2, 3, 4, 5];
/** Fewer than this in either group, and the page says it is too early to compare. */
export const MIN_COMPARE = 5;
/** Size is compared with the trader's recent trades: at most this many, at least SIZE_MIN. */
const SIZE_WINDOW = 20;
const SIZE_MIN = 5;
const DAY_MS = 86_400_000;

const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length === 0 ? null : s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};
const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);

export function totalsOf(trades: (ReviewTrade & { fees?: number; gross?: number | null })[], clock: ReviewClock): Totals {
  const finished = trades.filter(t => t.net != null);
  const wins = finished.filter(t => t.net! > 0).length;
  return {
    trades: trades.length,
    finished: finished.length,
    open: trades.length - finished.length,
    wins,
    losses: finished.length - wins,
    gross: finished.length ? sum(finished.map(t => t.gross ?? 0)) : null,
    fees: sum(finished.map(t => t.fees ?? 0)),
    net: sum(finished.map(t => t.net!)),
    winRate: finished.length ? wins / finished.length : null,
    tradingDays: new Set(trades.map(t => clock.day(t.openedAt))).size,
  };
}

/**
 * Which of the period's trades show each pattern. `history` is the trader's earlier trades
 * (oldest first), so "usual" size and day counts do not depend on the period alone.
 */
export function findPatterns(period: ReviewTrade[], history: ReviewTrade[], clock: ReviewClock): Map<PatternId, Set<ReviewTrade>> {
  const all = [...history, ...period].sort((a, b) => a.openedAt.getTime() - b.openedAt.getTime());
  const inPeriod = new Set(period);
  const found = new Map<PatternId, Set<ReviewTrade>>(
    (["quick_after_loss", "bigger_after_loss", "held_losers", "busy_days", "late_night"] as PatternId[]).map(id => [id, new Set()]));

  // The last trade closed before each opening, and whether it lost.
  const byClose = all.filter(t => t.closedAt && t.net != null).sort((a, b) => a.closedAt!.getTime() - b.closedAt!.getTime());
  let c = 0;
  all.forEach((t, i) => {
    while (c < byClose.length && byClose[c].closedAt!.getTime() <= t.openedAt.getTime()) c++;
    if (!inPeriod.has(t)) return;
    const prev = c > 0 ? byClose[c - 1] : null;
    const afterLoss = prev != null && prev.net! < 0 ? t.openedAt.getTime() - prev.closedAt!.getTime() : null;
    if (afterLoss != null && afterLoss <= QUICK_MINUTES * 60_000) found.get("quick_after_loss")!.add(t);
    const recent = all.slice(Math.max(0, i - SIZE_WINDOW), i).map(x => x.notional).filter(n => n > 0);
    const usual = recent.length >= SIZE_MIN ? median(recent) : null;
    if (afterLoss != null && afterLoss <= DAY_MS && usual && t.notional >= BIGGER_SIZE * usual) found.get("bigger_after_loss")!.add(t);
    if (NIGHT_HOURS.includes(clock.hour(t.openedAt))) found.get("late_night")!.add(t);
  });

  // Losers kept open much longer than the period's typical winner.
  const held = (t: ReviewTrade) => t.closedAt && t.closedAt > t.openedAt ? t.closedAt.getTime() - t.openedAt.getTime() : null;
  const winnerHold = median(period.filter(t => t.net != null && t.net > 0).map(held).filter((h): h is number => h != null));
  if (winnerHold) for (const t of period) if (t.net != null && t.net < 0 && (held(t) ?? 0) > HELD_TIMES * winnerHold) found.get("held_losers")!.add(t);

  // Days with far more trades than the trader's usual day.
  const perDay = new Map<string, ReviewTrade[]>();
  for (const t of all) {
    const d = clock.day(t.openedAt);
    perDay.set(d, [...(perDay.get(d) ?? []), t]);
  }
  const usualDay = median([...perDay.values()].map(ts => ts.length)) ?? 0;
  for (const ts of perDay.values()) {
    if (ts.length >= Math.max(BUSY_MIN, BUSY_TIMES * usualDay)) for (const t of ts) if (inPeriod.has(t)) found.get("busy_days")!.add(t);
  }
  return found;
}

function patternOf(id: PatternId, flagged: Set<ReviewTrade>, period: ReviewTrade[], detail: Record<string, number | null>): Pattern {
  const fin = period.filter(t => t.net != null);
  const mine = fin.filter(t => flagged.has(t));
  const rest = fin.filter(t => !flagged.has(t));
  const avg = (ts: ReviewTrade[]) => (ts.length ? sum(ts.map(t => t.net!)) / ts.length : null);
  const rate = (ts: ReviewTrade[]) => (ts.length ? ts.filter(t => t.net! > 0).length / ts.length : null);
  return {
    id, trades: mine.length, net: sum(mine.map(t => t.net!)), avgNet: avg(mine), winRate: rate(mine),
    others: rest.length, otherAvgNet: avg(rest), otherWinRate: rate(rest),
    comparable: mine.length >= MIN_COMPARE && rest.length >= MIN_COMPARE, detail,
  };
}

/** Groups days that have a note by one of its answers, with the days' result after fees. */
function groupDays(days: DayRow[], key: (d: DayRow) => string | null): Group[] {
  const groups = new Map<string, DayRow[]>();
  for (const d of days) {
    const k = key(d);
    if (k == null || d.finished === 0) continue;
    groups.set(k, [...(groups.get(k) ?? []), d]);
  }
  return [...groups].map(([k, ds]) => ({ key: k, days: ds.length, net: sum(ds.map(d => d.net)), avgNet: sum(ds.map(d => d.net)) / ds.length }))
    .sort((a, b) => b.avgNet - a.avgNet);
}

export function reviewPeriod(input: {
  period: (ReviewTrade & { fees: number; gross: number | null })[];
  history: ReviewTrade[];
  notes: ReviewNote[];
  clock: ReviewClock;
}) {
  const { period, history, notes, clock } = input;
  const found = findPatterns(period, history, clock);
  const held = (win: boolean) => median(period
    .filter(t => t.net != null && (t.net > 0) === win && t.closedAt && t.closedAt > t.openedAt)
    .map(t => (t.closedAt!.getTime() - t.openedAt.getTime()) / 60_000));
  const usualSize = median(history.slice(-SIZE_WINDOW).concat(period).map(t => t.notional).filter(n => n > 0));
  const allDays = new Map<string, number>();
  for (const t of [...history, ...period]) allDays.set(clock.day(t.openedAt), (allDays.get(clock.day(t.openedAt)) ?? 0) + 1);

  const patterns: Pattern[] = [
    patternOf("quick_after_loss", found.get("quick_after_loss")!, period, { minutes: QUICK_MINUTES }),
    patternOf("bigger_after_loss", found.get("bigger_after_loss")!, period, { times: BIGGER_SIZE, usualSize }),
    patternOf("held_losers", found.get("held_losers")!, period, { times: HELD_TIMES, winnerMinutes: held(true), loserMinutes: held(false) }),
    patternOf("busy_days", found.get("busy_days")!, period, { usualPerDay: median([...allDays.values()]), times: BUSY_TIMES }),
    patternOf("late_night", found.get("late_night")!, period, { fromHour: NIGHT_HOURS[0], toHour: NIGHT_HOURS[NIGHT_HOURS.length - 1] + 1 }),
  ];
  // The pattern that cost the most this period, if one clearly did.
  const costliest = patterns
    .filter(p => p.comparable && p.net < 0 && p.avgNet! < (p.otherAvgNet ?? 0))
    .sort((a, b) => a.net - b.net)[0]?.id ?? null;

  const noteOf = new Map(notes.map(n => [n.date, n]));
  const byDay = new Map<string, typeof period>();
  for (const t of period) {
    const d = clock.day(t.openedAt);
    byDay.set(d, [...(byDay.get(d) ?? []), t]);
  }
  const dates = [...new Set([...byDay.keys(), ...notes.map(n => n.date)])].sort();
  const days: DayRow[] = dates.map(date => {
    const ts = byDay.get(date) ?? [];
    const fin = ts.filter(t => t.net != null);
    const n = noteOf.get(date);
    return {
      date,
      weekday: new Date(date + "T12:00:00Z").getUTCDay(),
      trades: ts.length, finished: fin.length,
      wins: fin.filter(t => t.net! > 0).length, losses: fin.filter(t => t.net! <= 0).length,
      net: sum(fin.map(t => t.net!)), fees: sum(fin.map(t => t.fees)),
      patterns: patterns.map(p => p.id).filter(id => ts.some(t => found.get(id)!.has(t))),
      mood: n?.mood ?? null, sleep: n?.sleep ?? null, planFollowed: n?.planFollowed ?? null,
      noted: !!n && (n.mood != null || n.sleep != null || n.planFollowed != null),
    };
  });
  const traded = days.filter(d => d.trades > 0);
  const ranked = traded.filter(d => d.finished > 0).sort((a, b) => b.net - a.net);

  const weekdays = Array.from({ length: 7 }, (_, w) => {
    const ds = traded.filter(d => d.weekday === w);
    return { weekday: w, days: ds.length, trades: sum(ds.map(d => d.trades)), wins: sum(ds.map(d => d.wins)), losses: sum(ds.map(d => d.losses)), net: sum(ds.map(d => d.net)) };
  }).filter(w => w.days > 0);

  return {
    totals: totalsOf(period, clock),
    bestDay: ranked[0] && ranked[0].net > 0 ? { date: ranked[0].date, net: ranked[0].net } : null,
    worstDay: ranked.length && ranked[ranked.length - 1].net < 0 ? { date: ranked[ranked.length - 1].date, net: ranked[ranked.length - 1].net } : null,
    patterns,
    costliest,
    feelings: {
      tradingDays: traded.length,
      notedTradingDays: traded.filter(d => d.noted).length,
      mood: groupDays(days, d => d.mood),
      sleep: groupDays(days, d => d.sleep),
      plan: groupDays(days, d => (d.planFollowed == null ? null : d.planFollowed ? "yes" : "no")),
    },
    weekdays,
    days,
  };
}
