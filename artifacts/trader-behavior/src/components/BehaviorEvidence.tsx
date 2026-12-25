import type { ReactNode } from "react";
import { Link } from "wouter";
import { BookOpen, CircleCheck, CircleDashed, CircleDot, Info as About, Zap, type LucideIcon } from "lucide-react";
import { Amount, Tint } from "@/components/Amount";
import { StillNeeded } from "@/components/HabitCheck";
import { Info, Label as Explain } from "@/components/Info";
import { LiquidationDetail, type Liquidations } from "@/components/LiquidationHabit";
import { Panel, Tile } from "@/components/Panel";
import { useBuyHabitText } from "@/lib/buy-habits-text";
import { signedAmt } from "@/lib/currency";
import type { Term } from "@/lib/glossary";
import { useI18n } from "@/lib/i18n";
import { say, spanText, percent } from "@/lib/say";
import { cn } from "@/lib/utils";

/**
 * The habits of the Behavior page: the score, one line for each habit, and what is behind the chosen one.
 * Numbers: `evidence` and `liquidations` of GET /api/tba/behavior (api-python/traderboard/evidence.py, behavior.py).
 */

type Status = "detected" | "opposite" | "minimal" | "inconclusive" | "insufficient_data";
interface Measure {
  id: string;
  domain: string | null;
  status: Status;
  delta: number | null;
  range: [number, number] | null;
  points: number | null;
  sample: { loss: number; win: number; neededEach: number };
}
export interface BuyHabit {
  id: "chasing" | "lottery";
  status: "costs_you" | "better" | "inconclusive" | "insufficient_data" | "not_checked";
  trades: number; others: number; neededEach: number; net: number;
  avgNet: number | null; otherAvgNet: number | null; diff: number | null; range: [number, number] | null;
}
export interface Evidence {
  score: { points: number; range: [number, number] } | null;
  profile: string;
  measures: Measure[];
  result: {
    closedTrades: number; gross: number; fees: number; net: number; feesErasedProfit: boolean;
    meanNetPerTrade: number | null; meanRange: [number, number] | null; verdict: string;
  };
  tradesWithoutCloseTime: number;
  buyHabits?: BuyHabit[];
}
/** How long winners and losers were usually held, in hours. */
export interface Held { winner: number | null; loser: number | null }

/** A local day as YYYY-MM-DD. */
const daysAgo = (n: number) => { const d = new Date(); d.setDate(d.getDate() - n); return d.toLocaleDateString("en-CA"); };
const scholar = (title: string) => `https://scholar.google.com/scholar?q=${encodeURIComponent(`"${title}"`)}`;

// Only studies whose abstract or full text was checked. Details: docs/BEHAVIOR_METHOD.md
const STUDIES: Record<string, { label: string; url: string }[]> = {
  loss_holding: [
    { label: "Odean 1998", url: "https://faculty.haas.berkeley.edu/odean/papers/disposition/disposition.html" },
    { label: "Fischbacher et al. 2017", url: "https://ideas.repec.org/a/oup/rfinst/v30y2017i6p2110-2129..html" },
  ],
  size_later_in_day: [
    { label: "Coval & Shumway 2005", url: "https://ideas.repec.org/a/bla/jfinan/v60y2005i1p1-34.html" },
    { label: "Liu et al. 2010", url: "https://ideas.repec.org/a/inm/ormnsc/v56y2010i4p606-620.html" },
  ],
  size_after_loss: [
    { label: "Imas 2016", url: "https://econpapers.repec.org/RePEc:aea:aecrev:v:106:y:2016:i:8:p:2086-2109" },
    { label: "Suhonen & Saastamoinen 2018", url: "https://ideas.repec.org/a/inm/ormnsc/v64y2018i6p2797-2808.html" },
  ],
  reentry_speed: [],
  chasing: [
    { label: "Barber & Odean 2008", url: scholar("All that glitters: The effect of attention and news on the buying behavior of individual and institutional investors") },
    { label: "Barber et al. 2022", url: scholar("Attention-induced trading and returns: Evidence from Robinhood users") },
  ],
  lottery: [
    { label: "Bali, Cakici & Whitelaw 2011", url: scholar("Maxing out: Stocks as lotteries and the cross-section of expected returns") },
    { label: "Kumar 2009", url: scholar("Who gambles in the stock market?") },
  ],
  result: [
    { label: "Barber et al. 2014", url: "https://ideas.repec.org/a/eee/finmar/v18y2014icp1-24.html" },
    { label: "Barber & Odean 2000", url: "https://econpapers.repec.org/RePEc:bla:jfinan:v:55:y:2000:i:2:p:773-806" },
  ],
};
/** The ⓘ explanation of each habit. */
const TERM: Record<string, Term> = {
  loss_holding: "holdLosers", size_later_in_day: "sizeLater", size_after_loss: "sizeAfterLoss", reentry_speed: "reentry",
  chasing: "chasing", lottery: "lottery",
};

export function Studies({ id }: { id: string }) {
  const { t } = useI18n(), studies = STUDIES[id];
  return (
    <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
      <BookOpen aria-hidden className="h-3.5 w-3.5 shrink-0" />
      {studies.length === 0 ? t("evidence.noStudy") : studies.map(s => <a key={s.url} href={s.url} target="_blank" rel="noreferrer" className="underline hover:text-foreground" dir="ltr">{s.label}</a>)}
    </p>
  );
}

/** The research, folded so the result comes first. */
export const Why = ({ children }: { children: ReactNode }) => (
  <details className="text-xs">
    <summary className="cursor-pointer list-none select-none text-primary hover:underline">{say("Why this matters")}</summary>
    <div className="space-y-1.5 pt-1.5 leading-relaxed text-muted-foreground">{children}</div>
  </details>
);

// ── what each habit looks like ──────────────────────────────────────────────
type State = "good" | "work" | "note" | "unclear" | "building";
const LOOK: Record<State, { icon: LucideIcon; tone: string; paint: string }> = {
  good: { icon: CircleCheck, tone: "text-emerald-600 dark:text-emerald-400", paint: "var(--up-600)" },
  work: { icon: CircleDot, tone: "text-amber-600 dark:text-amber-400", paint: "rgb(217 119 6)" },
  note: { icon: About, tone: "text-primary", paint: "hsl(var(--primary))" },
  unclear: { icon: CircleDashed, tone: "text-muted-foreground", paint: "hsl(var(--muted-foreground))" },
  building: { icon: CircleDashed, tone: "text-muted-foreground", paint: "hsl(var(--muted-foreground))" },
};
export interface Habit {
  id: string; name: string; state: State; words: string;
  /** How much of what is needed is there, from 0 to 1, while it cannot be judged yet. */
  ready?: number;
  measure?: Measure; buys?: BuyHabit; liquidations?: Liquidations;
}

/** Every habit that is looked at, with what it shows in a few words. */
export function useHabits(evidence: Evidence | undefined, liquidations: Liquidations | undefined): Habit[] {
  const { t } = useI18n(), bx = useBuyHabitText();
  if (!evidence) return [];
  const words: Record<State, string> = { good: say("In good shape"), work: say("Room to improve"), note: "", unclear: say("Nothing clear either way yet"), building: say("Taking shape") };
  const share = (a: number, b: number, need: number) => (Math.min(a, need) + Math.min(b, need)) / (2 * need);
  return [
    ...evidence.measures.map((m): Habit => {
      // Bigger trades after wins than after losses: neither good nor bad by itself.
      const afterWins = m.status === "opposite" && m.id.startsWith("size");
      const state: State = m.status === "detected" ? "work" : afterWins ? "note" : m.status === "inconclusive" ? "unclear" : m.status === "insufficient_data" ? "building" : "good";
      return { id: m.id, name: t(`evidence.${m.id}.name`), state, words: m.status === "opposite" ? t(`evidence.${m.id}.opposite`) : words[state], measure: m,
        ...(state === "building" && { ready: share(m.sample.loss, m.sample.win, m.sample.neededEach) }) };
    }),
    ...(evidence.buyHabits ?? []).map((h): Habit => {
      const state: State = h.status === "costs_you" ? "work" : h.status === "better" ? "good" : h.status === "inconclusive" ? "unclear" : "building";
      return { id: h.id, name: bx(h.id), state, words: h.status === "not_checked" ? bx("not_checked") : h.status === "better" ? bx("better") : words[state], buys: h,
        ...(h.status === "insufficient_data" && { ready: share(h.trades, h.others, h.neededEach) }) };
    }),
    ...(liquidations?.trades ? [{ id: "liquidated", name: say("Trades the exchange closed"), state: "work" as const, words: words.work, liquidations }] : []),
  ];
}
/** The one to begin with: the first with room to improve, else the first that can be judged. */
export const firstOf = (habits: Habit[]) => habits.find(h => h.state === "work") ?? habits.find(h => h.state !== "building") ?? habits[0];

const asPercent = (d: number) => Math.round((d + 1) * 50);
/** Money kept left to right inside any sentence. */
const usd = (n: number) => `\u2066${signedAmt(n, false)}\u2069`;

/** From never to always. The line in the middle is "no difference", the pale part is the likely range. */
function Track({ at, range, paint }: { at: number; range: [number, number]; paint: string }) {
  return (
    <span aria-hidden className="relative block h-1.5 rounded-full bg-muted">
      <span className="absolute inset-y-0 rounded-full opacity-35" style={{ insetInlineStart: `${range[0]}%`, width: `${Math.max(1, range[1] - range[0])}%`, background: paint }} />
      <span className="absolute -inset-y-1 w-px bg-muted-foreground/70" style={{ insetInlineStart: "50%" }} />
      <span className="absolute -top-[3px] h-3 w-3 rounded-full ring-2 ring-card" style={{ insetInlineStart: `calc(${at}% - 6px)`, background: paint }} />
    </span>
  );
}
const Part = ({ v, paint }: { v: number; paint: string }) => (
  <span aria-hidden className="block h-1.5 rounded-full bg-muted"><span className="block h-full rounded-full" style={{ width: `${v ? Math.max(2, Math.min(1, v) * 100) : 0}%`, background: paint }} /></span>
);

/** One line for each habit; the chosen one is opened beside the list. */
export function HabitList({ habits, chosen, onPick }: { habits: Habit[]; chosen?: string; onPick: (id: string) => void }) {
  return (
    <Panel title={say("Your habits, one by one")} note={say("Choose one to see what is behind it.")}>
      <ul className="-mx-2 divide-y divide-border/50">
        {habits.map(h => {
          const { icon: Icon, tone, paint } = LOOK[h.state], m = h.measure, b = h.buys, l = h.liquidations;
          return (
            <li key={h.id}>
              <button type="button" onClick={() => onPick(h.id)} aria-pressed={chosen === h.id}
                className={cn("grid w-full grid-cols-[minmax(0,1fr)_5.5rem] items-center gap-x-5 gap-y-1 rounded-lg px-2 py-2.5 text-start hover:bg-muted/50 sm:grid-cols-[minmax(0,1fr)_10rem_5.5rem]", chosen === h.id && "bg-primary/10")}>
                <span className="flex min-w-0 items-start gap-2.5">
                  <Icon aria-hidden className={cn("mt-0.5 h-4 w-4 shrink-0", tone)} />
                  <span className="min-w-0"><span className="block text-sm font-medium leading-snug">{h.name}</span><span className={cn("block text-xs", tone)}>{h.words}</span></span>
                </span>
                <span className="hidden sm:block">
                  {h.ready != null ? <Part v={h.ready} paint="hsl(var(--primary))" />
                    : m?.delta != null && m.range ? <Track at={asPercent(m.delta)} range={[asPercent(m.range[0]), asPercent(m.range[1])]} paint={paint} />
                    : l ? <Part v={l.trades / (l.trades + l.others)} paint={paint} /> : null}
                </span>
                <span className="text-end leading-tight">
                  {h.ready != null ? <><b className="text-sm">{percent(Math.floor(h.ready * 100))}</b><span className="block text-[11px] text-muted-foreground">{say("of the trades needed")}</span></>
                    : m?.delta != null ? <><b className="text-sm tabular-nums">{percent(asPercent(m.delta))}</b><span className="block text-[11px] text-muted-foreground">{say("of the time")}</span></>
                    : b?.diff != null ? <><Amount v={b.diff} className="text-sm font-bold" /><span className="block text-[11px] text-muted-foreground">{say("for each buy")}</span></>
                    : l ? <><b className="text-sm tabular-nums">{l.trades.toLocaleString("en-US")}</b><span className="block text-[11px] text-muted-foreground">{say("out of {n}", { n: (l.trades + l.others).toLocaleString("en-US") })}</span></> : "–"}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      {habits.some(h => h.measure?.delta != null) && <p className="mt-2 text-[11px] text-muted-foreground">{say("The line in the middle means no difference after a win or a loss. The pale part is the likely range.")}</p>}
    </Panel>
  );
}

/** What is behind the chosen habit: what it means for this trader, what may help, and the research. */
export function HabitDetail({ habit: h, first, held, range }: { habit: Habit; first: boolean; held: Held; range: string }) {
  const { t } = useI18n(), bx = useBuyHabitText();
  const { icon: Icon, tone, paint } = LOOK[h.state], m = h.measure, b = h.buys;
  const tip = (text: string) => <p className="border-s-2 border-primary ps-3 text-sm leading-relaxed">{text}</p>;
  return (
    <section className="space-y-3 rounded-xl border border-primary/30 bg-card p-4">
      <div>
        <p className="text-[11px] font-medium text-muted-foreground">{first && h.state === "work" ? say("Worth working on first") : say("A closer look")}</p>
        <h2 className="mt-0.5 font-semibold leading-snug">{TERM[h.id] ? <Explain wrap term={TERM[h.id]}>{h.name}</Explain> : h.name}</h2>
        <p className={cn("mt-1 flex items-center gap-1.5 text-xs font-medium", tone)}><Icon aria-hidden className="h-3.5 w-3.5" />{h.words}</p>
      </div>

      {m && <>
        {m.delta != null && m.range ? <>
          <p className="text-sm"><b className="me-1.5 text-2xl">{percent(asPercent(m.delta))}</b><span className="text-muted-foreground">{t(`evidence.${m.id}.meaning`)}</span></p>
          <Track at={asPercent(m.delta)} range={[asPercent(m.range[0]), asPercent(m.range[1])]} paint={paint} />
          <p className="text-xs text-muted-foreground">
            {t("evidence.evenIs50")} {t("evidence.likelyRange")}: <bdi dir="ltr">{percent(`${asPercent(m.range[0])}–${asPercent(m.range[1])}`)}</bdi>.
            {m.points == null ? ` ${t("evidence.notScored")}` : m.status !== "inconclusive" && ` ${t("evidence.points")}: ${m.points}/100.`}
          </p>
        </> : <>
          <p className="text-sm text-muted-foreground">{t(m.id === "size_later_in_day" ? "evidence.needDays" : "evidence.needTrades")}</p>
          <div className="grid grid-cols-2 gap-2">
            {([["afterLoss", m.sample.loss], ["afterWin", m.sample.win]] as const).map(([k, n]) => <Tile key={k} label={t(`evidence.${k}`).replace(/[:：]\s*$/, "")} value={<bdi dir="ltr">{Math.min(n, m.sample.neededEach)}/{m.sample.neededEach}</bdi>} />)}
          </div>
        </>}
        {m.id === "loss_holding" && held.winner != null && held.loser != null && (
          <div className="grid grid-cols-2 gap-2">
            <Tile label={t("behavior.winHold")} value={spanText(held.winner * 60)} />
            <Tile label={t("behavior.lossHold")} value={spanText(held.loser * 60)} note={held.winner > 0 && say("{n} times the winners' time", { n: (held.loser / held.winner).toFixed(1) })} />
          </div>
        )}
        {m.status === "detected" && m.domain && tip(t(`evidence.tips.${m.domain}`))}
        <Why><p>{t(`evidence.${m.id}.study`)}</p><Studies id={m.id} /></Why>
      </>}

      {b && <>
        <p className="text-sm text-muted-foreground">{bx(b.id === "chasing" ? "chasingRule" : "lotteryRule")}</p>
        {b.status === "not_checked" ? <p className="text-sm text-muted-foreground">{bx("notChecked")}</p> : <>
          <div className="grid grid-cols-2 gap-2">
            <Tile label={say("Buys like this")} value={b.avgNet == null ? "–" : <Amount v={b.avgNet} />} note={say("the average of {n}", { n: b.trades })} />
            <Tile label={say("Your other buys")} value={b.otherAvgNet == null ? "–" : <Amount v={b.otherAvgNet} />} note={say("the average of {n}", { n: b.others })} />
          </div>
          <p className="text-xs text-muted-foreground">{b.diff != null && b.range ? <Tint text={bx("range", { d: usd(b.diff), lo: usd(b.range[0]), hi: usd(b.range[1]) })} /> : bx("need", { n: b.neededEach, a: b.trades, b: b.others })}</p>
        </>}
        {b.status === "costs_you" && tip(bx("tip"))}
        <Why><Studies id={b.id} /></Why>
      </>}

      {h.liquidations && <LiquidationDetail data={h.liquidations} range={range} />}
    </section>
  );
}

// ── the score ───────────────────────────────────────────────────────────────
const HEADLINE: Record<string, () => string> = {
  holds_losers: () => say("One habit worth working on: letting go of losing trades"),
  raises_risk_after_losses: () => say("One habit worth working on: your size after a loss"),
  both: () => say("Two habits worth working on"),
  more_risk_after_wins: () => say("Your trades grow after wins"),
  no_strong_bias: () => say("Steady habits. Well done."),
  not_enough_evidence: () => say("Nothing clear either way yet"),
  not_enough_data: () => say("Your habits are taking shape"),
};

/** The answer first: the score, what it says in one line, and how sure it is. */
export function HabitScore({ evidence }: { evidence: Evidence }) {
  const { t } = useI18n(), { score, profile, result, tradesWithoutCloseTime } = evidence;
  const paint = !score ? "" : score.points >= 75 ? "var(--up-600)" : "rgb(217 119 6)";
  return (
    <section className="grid items-center gap-x-8 gap-y-3 rounded-xl border border-border bg-card p-4 md:grid-cols-[12rem_minmax(0,1fr)]">
      <div className="space-y-1.5">
        <p className="text-xs text-muted-foreground"><Explain wrap term="disciplineScore">{say("Your habits score")}</Explain></p>
        {score ? <>
          <p className="text-4xl font-bold leading-none"><bdi dir="ltr">{score.points}<span className="text-lg font-normal text-muted-foreground">/100</span></bdi></p>
          <span aria-hidden className="relative block h-2 rounded-full bg-muted">
            <span className="absolute inset-y-0 rounded-full opacity-35" style={{ insetInlineStart: `${score.range[0]}%`, width: `${Math.max(1, score.range[1] - score.range[0])}%`, background: paint }} />
            <span className="absolute -top-0.5 h-3 w-3 rounded-full ring-2 ring-card" style={{ insetInlineStart: `calc(${score.points}% - 6px)`, background: paint }} />
          </span>
          <p className="text-xs text-muted-foreground">{t("evidence.likelyRange")}: <bdi dir="ltr">{score.range[0]}–{score.range[1]}</bdi><Info term="likelyRange" className="align-middle" /></p>
        </> : <>
          <p className="text-4xl font-bold leading-none">{result.closedTrades.toLocaleString("en-US")}</p>
          <p className="text-xs text-muted-foreground">{say("finished trades so far. The score comes with a few more.")}</p>
        </>}
      </div>
      <div className="min-w-0 space-y-1.5">
        <h2 className="text-xl font-bold leading-snug">{(HEADLINE[profile] ?? HEADLINE.not_enough_evidence)()}</h2>
        <p className="max-w-2xl text-sm leading-relaxed text-muted-foreground">{t(`evidence.profiles.${profile}.text`)}</p>
        {profile === "not_enough_data" && result.closedTrades > 0 && <div className="space-y-1 text-sm text-muted-foreground">
          <StillNeeded />
          <p>{say("The dashboard can already show single trades where a habit appeared.")} <Link href={`/behavior?from=${daysAgo(364)}&to=${daysAgo(0)}&look=habits`} className="text-primary hover:underline">{say("See them")}</Link></p>
        </div>}
        <p className="max-w-3xl text-xs text-muted-foreground">{t("evidence.scoreNote")}</p>
        {tradesWithoutCloseTime > 0 && <p className="flex items-center gap-1.5 text-xs text-muted-foreground"><Zap aria-hidden className="h-3.5 w-3.5 shrink-0 text-primary" />{tradesWithoutCloseTime} {t("evidence.missingClose")}</p>}
      </div>
    </section>
  );
}
