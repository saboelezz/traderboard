/**
 * Evidence-based behaviour analysis. Method and citations: docs/BEHAVIOR_METHOD.md
 *
 * Each trader is compared with their own history, never with a fixed rule.
 * Every measure is Cliff's delta: the chance that a value from the "after/with a
 * loss" group is higher than one from the "win" group, minus the reverse.
 * 0 = no difference, +1 = always higher with losses, -1 = always lower.
 *
 * Win rate and profit never affect points: they are outcomes, not behaviour.
 */

export interface EvidenceTrade {
  openedAt: Date;
  closedAt: Date | null;
  /** Entry price x quantity. */
  notional: number;
  /** Profit before fees. */
  grossPnl: number;
  fees: number;
}

export type MeasureId = "loss_holding" | "size_later_in_day" | "size_after_loss" | "reentry_speed";
export type Status = "detected" | "opposite" | "minimal" | "inconclusive" | "insufficient_data";
type Domain = "letting_go" | "risk_after_loss";

export interface Measure {
  id: MeasureId;
  domain: Domain | null;
  status: Status;
  delta: number | null;
  range: [number, number] | null;
  /** 100 = no bias. Null when the measure does not count towards the score. */
  points: number | null;
  sample: { loss: number; win: number; neededEach: number };
}

export interface EvidenceReport {
  score: { points: number; range: [number, number] } | null;
  profile: "holds_losers" | "raises_risk_after_losses" | "both" | "more_risk_after_wins"
    | "no_strong_bias" | "not_enough_evidence" | "not_enough_data";
  measures: Measure[];
  result: {
    closedTrades: number;
    gross: number;
    fees: number;
    net: number;
    feesErasedProfit: boolean;
    meanNetPerTrade: number | null;
    meanRange: [number, number] | null;
    verdict: "profit_beyond_luck" | "loss_beyond_luck" | "not_distinguishable_from_luck" | "insufficient_data";
  };
  tradesWithoutCloseTime: number;
}

const DAY_MS = 86_400_000;
const BOOTSTRAPS = 2000;
// Four behaviours are tested at once, so each range is widened (Bonferroni) to
// keep the overall false-alarm rate near 5%.
const TESTS = 4;
const TAIL = 0.05 / TESTS / 2;
const MIN_TRADES = 20;
const MIN_DAYS_EACH = 10;
const MIN_DISTINCT_DAYS = 10;
/** If even the top of the range is below this, any bias is small. */
const SMALL_DELTA = 0.2;

/** `day` is an index into the list of days traded. */
interface Item { value: number; loss: boolean; day: number }

interface PreparedGroup { items: Item[]; loss: number; win: number }

/** Deterministic, so the same trades always produce the same report. */
function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function median(values: number[]): number {
  const s = [...values].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

/** Cliff's delta with a weight per day index. `items` must be sorted by value. */
function delta(items: Item[], weight: ArrayLike<number>): number | null {
  let lossSeen = 0, winSeen = 0, lossHigher = 0, winHigher = 0;
  for (let i = 0; i < items.length;) {
    let l = 0, w = 0, j = i;
    for (; j < items.length && items[j].value === items[i].value; j++) {
      if (items[j].loss) l += weight[items[j].day]; else w += weight[items[j].day];
    }
    lossHigher += l * winSeen;
    winHigher += w * lossSeen;
    lossSeen += l;
    winSeen += w;
    i = j;
  }
  return lossSeen && winSeen ? (lossHigher - winHigher) / (lossSeen * winSeen) : null;
}

function quantileRange(samples: number[]): [number, number] {
  const s = [...samples].sort((a, b) => a - b);
  const at = (q: number) => s[Math.min(s.length - 1, Math.max(0, Math.round(q * (s.length - 1))))];
  return [at(TAIL), at(1 - TAIL)];
}

const toPoints = (d: number) => 100 * (1 - Math.max(0, d));
const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;

function prepare(items: Item[]): PreparedGroup {
  const loss = items.filter(i => i.loss).length;
  return { items: [...items].sort((a, b) => a.value - b.value), loss, win: items.length - loss };
}

/**
 * How close an account is to its first comparison (loss_holding, the one that needs least).
 * The getting-started guide shows this, so it must use the same filters as analyseBehavior.
 */
export function reportProgress(trades: EvidenceTrade[], dayOf: (d: Date) => string) {
  const counted = trades.filter(t => t.closedAt != null && t.closedAt.getTime() > t.openedAt.getTime() && t.grossPnl - t.fees !== 0);
  const wins = counted.filter(t => t.grossPnl - t.fees > 0).length;
  const losses = counted.length - wins;
  const days = new Set(counted.map(t => dayOf(t.openedAt))).size;
  return {
    wins, losses, days, neededEach: MIN_TRADES, neededDays: MIN_DISTINCT_DAYS,
    ready: wins >= MIN_TRADES && losses >= MIN_TRADES && days >= MIN_DISTINCT_DAYS,
  };
}

export function analyseBehavior(trades: EvidenceTrade[], tzOffsetMinutes = 0): EvidenceReport {
  const localMs = (d: Date) => d.getTime() + tzOffsetMinutes * 60_000;
  const dayNumber = (d: Date) => Math.floor(localMs(d) / DAY_MS);
  const net = (t: EvidenceTrade) => t.grossPnl - t.fees;

  const all = [...trades].sort((a, b) => a.openedAt.getTime() - b.openedAt.getTime());
  const dayIndex = new Map<number, number>();
  for (const t of all) if (!dayIndex.has(dayNumber(t.openedAt))) dayIndex.set(dayNumber(t.openedAt), dayIndex.size);
  const dayOf = (d: Date) => dayIndex.get(dayNumber(d))!;
  const dayCount = dayIndex.size;
  type Timed = EvidenceTrade & { closedAt: Date };
  const timed = all.filter((t): t is Timed => t.closedAt != null && t.closedAt.getTime() > t.openedAt.getTime());

  // 1. Are losers held longer than winners?
  const holding: Item[] = timed
    .filter(t => net(t) !== 0)
    .map(t => ({ value: t.closedAt.getTime() - t.openedAt.getTime(), loss: net(t) < 0, day: dayOf(t.openedAt) }));

  // 2 & 3. What happens in the 24 hours after a result is known?
  // Size is relative to the trader's recent typical size, so account growth is not read as bias.
  const sizing: Item[] = [];
  const reentry: Item[] = [];
  const byClose = [...timed].sort((a, b) => a.closedAt.getTime() - b.closedAt.getTime());
  let closedCount = 0;
  let lastReentryFrom: Timed | null = null;
  all.forEach((t, i) => {
    while (closedCount < byClose.length && byClose[closedCount].closedAt.getTime() <= t.openedAt.getTime()) closedCount++;
    const prev = closedCount > 0 ? byClose[closedCount - 1] : null;
    if (!prev || net(prev) === 0) return;
    const gap = t.openedAt.getTime() - prev.closedAt.getTime();
    if (gap > DAY_MS) return;
    const item = { loss: net(prev) < 0, day: dayOf(t.openedAt) };
    const recent = all.slice(Math.max(0, i - 20), i).map(x => x.notional);
    if (recent.length >= 5 && median(recent) > 0) sizing.push({ ...item, value: t.notional / median(recent) });
    // Only the first entry after each close is a re-entry. Negated so that higher = faster.
    if (prev !== lastReentryFrom) reentry.push({ ...item, value: -gap });
    lastReentryFrom = prev;
  });

  // 4. Trade size in the later half of the day, after an early loss or gain.
  // Uses average size, not total: a long-held early loser pushes the day's other trades
  // later, which would inflate the total without any change in behaviour.
  const laterSize: Item[] = [];
  if (timed.length > 0) {
    const split = median(all.map(t => localMs(t.openedAt) % DAY_MS));
    const days = new Map<number, { early: number; late: number[] }>();
    for (const t of all) {
      const day = dayOf(t.openedAt);
      const d = days.get(day) ?? { early: 0, late: [] };
      const splitAt = dayNumber(t.openedAt) * DAY_MS + split;
      if (localMs(t.openedAt) > splitAt) d.late.push(t.notional);
      else if (t.closedAt && localMs(t.closedAt) <= splitAt) d.early += net(t);
      days.set(day, d);
    }
    for (const [day, d] of days) if (d.early !== 0 && d.late.length) laterSize.push({ value: mean(d.late), loss: d.early < 0, day });
  }

  const specs: { id: MeasureId; domain: Domain | null; needed: number; group: PreparedGroup }[] = [
    { id: "loss_holding", domain: "letting_go", needed: MIN_TRADES, group: prepare(holding) },
    { id: "size_after_loss", domain: "risk_after_loss", needed: MIN_TRADES, group: prepare(sizing) },
    { id: "size_later_in_day", domain: "risk_after_loss", needed: MIN_DAYS_EACH, group: prepare(laterSize) },
    // No study found that tests this directly, so it is shown but never scored.
    { id: "reentry_speed", domain: null, needed: MIN_TRADES, group: prepare(reentry) },
  ];
  const usable = specs.filter(s => s.group.loss >= s.needed && s.group.win >= s.needed
    && new Set(s.group.items.map(i => i.day)).size >= MIN_DISTINCT_DAYS);

  /**
   * Each domain counts equally, using its first usable measure in the order above.
   * Averaging both risk measures would let a vague one hide a clear one.
   */
  const counted = (["letting_go", "risk_after_loss"] as const).map(dom => usable.find(s => s.domain === dom)?.id);
  const scoreFrom = (deltas: Map<MeasureId, number>): number | null => {
    const points = counted.map(id => (id ? deltas.get(id) : undefined)).filter(d => d != null).map(toPoints);
    return points.length === counted.length ? mean(points) : null;
  };

  const point = new Map<MeasureId, number>();
  for (const s of usable) point.set(s.id, delta(s.group.items, new Uint32Array(dayCount).fill(1))!);

  const gross = all.reduce((s, t) => s + t.grossPnl, 0);
  const fees = all.reduce((s, t) => s + t.fees, 0);
  const dayNet = Array.from({ length: dayCount }, () => ({ sum: 0, n: 0 }));
  for (const t of all) {
    const d = dayNet[dayOf(t.openedAt)];
    d.sum += net(t);
    d.n++;
  }

  // Trades on the same day influence each other, so whole days are resampled, not single trades.
  const samples = new Map<MeasureId, number[]>(usable.map(s => [s.id, []]));
  const scoreSamples: number[] = [];
  const meanSamples: number[] = [];
  const random = rng(all.length * 7919 + 17);
  for (let b = 0; b < BOOTSTRAPS && dayCount > 0; b++) {
    const weight = new Uint32Array(dayCount);
    for (let k = 0; k < dayCount; k++) weight[Math.floor(random() * dayCount)]++;
    const drawn = new Map<MeasureId, number>();
    for (const s of usable) {
      const d = delta(s.group.items, weight);
      if (d != null) { drawn.set(s.id, d); samples.get(s.id)!.push(d); }
    }
    const sc = scoreFrom(drawn);
    if (sc != null) scoreSamples.push(sc);
    let sum = 0, n = 0;
    dayNet.forEach((d, day) => { sum += weight[day] * d.sum; n += weight[day] * d.n; });
    meanSamples.push(sum / n);
  }

  const measures: Measure[] = specs.map(s => {
    const sample = { loss: s.group.loss, win: s.group.win, neededEach: s.needed };
    const d = point.get(s.id);
    if (d == null) return { id: s.id, domain: s.domain, status: "insufficient_data", delta: null, range: null, points: null, sample };
    const range = quantileRange(samples.get(s.id)!);
    const status: Status = range[0] > 0 ? "detected" : range[1] < 0 ? "opposite" : range[1] < SMALL_DELTA ? "minimal" : "inconclusive";
    return { id: s.id, domain: s.domain, status, delta: d, range, points: counted.includes(s.id) ? Math.round(toPoints(d)) : null, sample };
  });

  const scored = measures.filter(m => m.domain);
  const has = (id: MeasureId, status: Status) => scored.some(m => m.id === id && m.status === status);
  const holds = has("loss_holding", "detected");
  const raises = has("size_later_in_day", "detected") || has("size_after_loss", "detected");
  const afterWins = has("size_later_in_day", "opposite") || has("size_after_loss", "opposite");
  const profile: EvidenceReport["profile"] =
    holds && raises ? "both"
    : holds ? "holds_losers"
    : raises ? "raises_risk_after_losses"
    : scored.every(m => m.status === "insufficient_data") ? "not_enough_data"
    : afterWins ? "more_risk_after_wins"
    : scored.every(m => m.status === "minimal" || m.status === "opposite") ? "no_strong_bias"
    : "not_enough_evidence";

  const score = scoreFrom(point);
  const enough = all.length >= MIN_TRADES && dayCount >= MIN_DISTINCT_DAYS;
  const meanRange = enough ? quantileRange(meanSamples) : null;

  return {
    score: score == null ? null : { points: Math.round(score), range: quantileRange(scoreSamples).map(Math.round) as [number, number] },
    profile,
    measures,
    result: {
      closedTrades: all.length,
      gross,
      fees,
      net: gross - fees,
      feesErasedProfit: gross > 0 && gross - fees <= 0,
      meanNetPerTrade: all.length ? (gross - fees) / all.length : null,
      meanRange,
      verdict: !meanRange ? "insufficient_data"
        : meanRange[0] > 0 ? "profit_beyond_luck"
        : meanRange[1] < 0 ? "loss_beyond_luck"
        : "not_distinguishable_from_luck",
    },
    tradesWithoutCloseTime: all.length - timed.length,
  };
}
