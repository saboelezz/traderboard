/** The Trends page counted here, for the trades that were clicked. Without a choice the server's own rows are shown. */
interface Dated { month: string; from: string; to: string }
interface Counted { finished: number; tradingDays: number; net: number; winRate: number | null; habitsNet: number; habitTrades: number; tradesPerDay: number | null }
interface OneTrade { day: string; net: number; habit: string | null }

/** Which period a trade was opened in; "" when it is in none. */
export function periodOf(periods: Dated[]): (t: { day: string }) => string {
  return t => {
    let a = 0, b = periods.length - 1;
    while (a <= b) {
      const i = (a + b) >> 1, p = periods[i];
      if (t.day < p.from) b = i - 1; else if (t.day > p.to) a = i + 1; else return p.month;
    }
    return "";
  };
}

/** The same periods with only these trades in them. What can't be counted from a part of the trades stays. */
export function countPeriods<P extends Dated & Counted, T extends OneTrade>(periods: P[], trades: T[], of: (t: T) => string): P[] {
  const by = new Map<string, { n: number; wins: number; net: number; habitsNet: number; habitTrades: number; days: Set<string> }>();
  for (const t of trades) {
    const k = of(t);
    let s = by.get(k);
    if (!s) by.set(k, s = { n: 0, wins: 0, net: 0, habitsNet: 0, habitTrades: 0, days: new Set() });
    s.n++; s.net += t.net; s.days.add(t.day);
    if (t.net > 0) s.wins++;
    if (t.habit) { s.habitsNet += t.net; s.habitTrades++; }
  }
  return periods.map(p => {
    const s = by.get(p.month);
    return { ...p, finished: s?.n ?? 0, tradingDays: s?.days.size ?? 0, net: s?.net ?? 0, winRate: s ? s.wins / s.n : null, habitsNet: s?.habitsNet ?? 0, habitTrades: s?.habitTrades ?? 0, tradesPerDay: s ? s.n / s.days.size : null };
  });
}
