import type { ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { BrainCircuit, CalendarCheck, CalendarDays, Clock, Flame, HeartPulse, Scale, Zap } from "lucide-react";
import { Amount, GAIN, OUT } from "@/components/Amount";
import { Fill } from "@/components/Fill";
import { Lines, type Line } from "@/components/Lines";
import { Panel } from "@/components/Panel";
import { BarRows, TipBox, VersusTip } from "@/components/Tips";
import { address } from "@/lib/calendar-place";
import { getJson } from "@/lib/get-json";
import { useI18n } from "@/lib/i18n";
import { useDayNames, type Group, type ReviewData } from "@/lib/review-data";
import { useReviewText } from "@/lib/review-text";
import { say, percent } from "@/lib/say";

/**
 * Why the result is what it is, at the foot of Review: one line for each reason, which opens the page that shows it in
 * full for the same dates. Numbers: GET /api/review and GET /api/board/answers (api-python/traderboard/board.py).
 */
interface Part { trades: number; net: number; wins: number }
export type HeldKey = "hour" | "day" | "week" | "longer";
interface Answers {
  enough: boolean;
  total: Part & { first: string | null };
  sizes: { wins: number; losses: number; avgWin: number | null; avgLoss: number | null; breakEven: number | null };
  held: (Part & { key: HeldKey })[];
  liquidated: Part & { others: number };
  worst: Part & { others: number; rest: number };
}

export const HELD: Record<HeldKey, () => string> = { hour: () => say("Under 1 hour"), day: () => say("1 to 24 hours"), week: () => say("1 to 7 days"), longer: () => say("Over 7 days") };
const count = (n: number) => n.toLocaleString("en-US");

/** Some of the trades beside the ones that are left. */
const besideTip = (title: string, name: string, p: Part & { others: number }, all: Part) => {
  const n = all.trades - p.trades, wins = all.wins - p.wins;
  return <VersusTip title={title} names={[say("All other trades"), name]} change={say("Difference")} rows={[
    [say("Trades"), "count", n, p.trades, true], [say("Net P&L"), "money", p.others, p.net], [say("Win rate"), "pct", n ? wins / n : null, p.trades ? p.wins / p.trades : null],
    [say("Average trade"), "money", n ? p.others / n : null, p.trades ? p.net / p.trades : null]]} />;
};

/** The calendar that shows these dates: their month, or the year they end in. */
const calendarOf = ({ from, to }: { from: string; to: string }) => `${address({ view: from.slice(0, 7) === to.slice(0, 7) ? "month" : "year", y: Number(to.slice(0, 4)), m: Number(to.slice(5, 7)) - 1 })}&of=pnl`;

/** The habits and the notes of these dates in a line each, with the figures Behavior shows. Also for Trends. */
export function useBehaviorLines(data: ReviewData | undefined): { habits?: Line; mood?: Line } {
  const rx = useReviewText(), f = useDayNames(), { t } = useI18n();
  if (!data) return {};
  const dates = `from=${data.from}&to=${data.to}`, page = t("nav.behavior");
  const seen = data.patterns.filter(p => p.trades > 0), main = seen.find(p => p.id === data.costliest);
  const habits: Line = {
    id: "habits", icon: BrainCircuit, name: say("Habits"), href: `/behavior?${dates}&look=habits`, to: page,
    text: main ? <Fill text={say("Habits seen: {n}. Most to gain: {name}, {a}.")} parts={{ n: seen.length, name: rx(main.id), a: <Amount v={main.net} /> }} />
      : seen.length ? say("Habits seen: {n}.", { n: seen.length }) : say("No costly habit in these dates. Well done."),
    tip: seen.length > 1 ? () => <TipBox title={say("Habits")} hint={say("Click to look closer")}><BarRows rows={[...seen].sort((a, b) => a.net - b.net).map(p => ({ key: p.id, name: rx(p.id), v: p.net }))} /></TipBox> : undefined,
  };
  const { feelings } = data, words = (kind: "mood" | "sleep" | "plan") => (g: Group) => ({ key: `${kind}-${g.key}`, days: g.days, v: g.avgNet, name: `${rx(kind)}: ${kind === "plan" ? rx(g.key as "yes" | "no") : t(`dayview.${g.key}`)}` });
  const noted = [...feelings.mood.map(words("mood")), ...feelings.sleep.map(words("sleep")), ...feelings.plan.map(words("plan"))].sort((a, b) => b.v - a.v);
  const best = noted.find(g => g.days > 1 && g.v > 0), without = data.days.filter(d => d.trades > 0 && !d.noted).reverse();
  return { habits, mood: noted.length ? {
    id: "mood", icon: HeartPulse, name: say("Mood, sleep and plan"), href: `/behavior?${dates}&look=mood`, to: page,
    text: <>{best ? <Fill text={say("Best days: {name}, {a} on average.")} parts={{ name: best.name, a: <Amount v={best.v} /> }} /> : null} {rx("feelCoverage", { a: feelings.notedTradingDays, b: feelings.tradingDays })}</>,
    tip: () => <TipBox title={rx("colAvgDay")} hint={say("Click to look closer")}><BarRows most={8} rows={noted} />
      {without.length > 0 && <><p className="border-t border-border pt-1.5 text-muted-foreground">{say("Trading days without a note")}</p><BarRows most={4} rows={without.map(d => ({ key: d.date, name: f.day(d.date), v: d.net }))} /></>}</TipBox>,
  } : undefined };
}

export default function ReviewLines({ data, onAll }: { data: ReviewData; onAll?: () => void }) {
  const rx = useReviewText(), f = useDayNames(), { t } = useI18n(), dates = `from=${data.from}&to=${data.to}`, { habits, mood: notes } = useBehaviorLines(data);
  const { data: answers } = useQuery<Answers>({ queryKey: ["board-answers", dates], queryFn: () => getJson(`/api/board/answers?${dates}`), staleTime: 30_000, placeholderData: prev => prev });
  const page = { trades: t("nav.trades"), risk: t("nav.risk") };
  const trades = (more: string) => `/trades?${dates}&${more}`;

  const why: (Line | false)[] = answers?.enough ? whyLines(answers, dates, page) : [];

  // ── notes, weekdays and days: from the review itself ──
  const lastTraded = [...data.days].reverse().find(d => d.trades > 0);
  const mood: Line | undefined = notes ?? (lastTraded && {
    id: "mood", icon: HeartPulse, name: say("Mood, sleep and plan"), href: `/day/${lastTraded.date}`, to: rx("writeNote", { date: f.day(lastTraded.date) }), text: <span className="font-normal">{rx("feelEmpty")}</span>,
  });

  const week = [...data.weekdays].sort((a, b) => b.net - a.net), top = week[0], last = week[week.length - 1];
  const weekday: Line | false = data.dayCount > 7 && week.length > 1 && {
    id: "weekday", icon: CalendarDays, name: rx("weekdayTitle"), href: trades("made=weekday"), to: page.trades,
    text: <Fill text={say("Best: {best}, {a}. Most room to improve: {last}, {b}.")} parts={{ best: f.weekday(top.weekday), a: <Amount v={top.net} />, last: f.weekday(last.weekday), b: <Amount v={last.net} /> }} />,
    tip: () => <TipBox title={rx("weekdayTitle")} hint={say("Click to look closer")}><BarRows most={7} rows={data.weekdays.map(w => ({ key: String(w.weekday), name: f.weekday(w.weekday), v: w.net }))} /></TipBox>,
  };
  const closed = data.days.filter(d => d.finished > 0), good = closed.filter(d => d.net > 0).length;
  const days: Line | false = closed.length > 1 && { id: "days", icon: CalendarCheck, name: say("All days"), href: calendarOf(data), to: t("nav.calendar"), text: say("Days that made money: {a} of {b}.", { a: good, b: closed.length }) };

  return (
    <Panel folds title={say("Look closer")} note={say("Each line opens the page that shows it in full, for the same dates.")}>
      <Lines rows={[...why, habits, mood, weekday, days]} />
      {answers && !answers.enough && answers.total.trades > 0 && (
        <p className="mt-2 text-xs text-muted-foreground">{say("There are fewer than 10 closed trades here, which is too few to explain a result.")}{" "}
          {onAll && <button type="button" onClick={onAll} className="font-semibold text-primary hover:underline">{say("Look at all your trades")}</button>}</p>
      )}
      {answers?.enough && <p className="mt-2 text-[11px] text-muted-foreground">{say("All results are after fees. A trade can count in more than one answer. Trades still open are left out.")}</p>}
    </Panel>
  );
}

function whyLines({ total, sizes, held, liquidated, worst }: Answers, dates: string, page: { trades: string; risk: string }): (Line | false)[] {
  const M = ({ v, said }: { v: number; said?: boolean }): ReactNode => <Amount v={v} said={said} />;
  const { avgWin, avgLoss } = sizes, rate = total.trades ? Math.round((total.wins / total.trades) * 100) : 0, need = sizes.breakEven == null ? null : Math.round(sizes.breakEven * 100);
  const trades = (more: string) => `/trades?${dates}&${more}`;

  const short = held.filter(h => h.key === "hour" || h.key === "day"), long = held.filter(h => h.key === "week" || h.key === "longer");
  const add = (l: Part[]) => l.reduce((a, h) => a + h.net, 0), s = add(short), l = add(long);
  const used = held.filter(h => h.trades > 0), best = [...used].sort((a, b) => b.net - a.net)[0], last = [...used].sort((a, b) => a.net - b.net)[0];
  const name = (k: HeldKey) => HELD[k]().toLowerCase();
  return [
    {
      id: "sizes", icon: Scale, name: say("Your wins against your losses"), href: `/risk?${dates}`, to: page.risk,
      text: avgWin == null ? say("None of these trades made money.") : avgLoss == null ? say("None of these trades lost money.")
        : avgLoss > avgWin * 1.1 ? <Fill text={say("It takes {x} average wins to make up for one average loss.")} parts={{ x: <span className={OUT}>{(avgLoss / avgWin).toFixed(1)}</span> }} />
        : avgWin > avgLoss * 1.1 ? <Fill text={say("One average win covers {x} average losses.")} parts={{ x: <span className={GAIN}>{(avgWin / avgLoss).toFixed(1)}</span> }} />
        : say("Your average win and average loss are about the same size."),
      tip: avgWin != null && avgLoss != null ? () => <TipBox title={say("Your wins against your losses")} hint={say("Click to look closer")} lines={[{ name: say("Average win"), value: <M v={avgWin} /> }, { name: say("Average loss"), value: <M v={-avgLoss} /> }, { name: say("Win rate you need"), value: percent(need!) }, { name: say("Your win rate"), value: percent(rate!), strong: true }]} /> : undefined,
    },
    used.length > 0 && {
      id: "held", icon: Clock, name: say("How long you hold"), href: trades("made=held"), to: page.trades,
      text: s > 0 && l < 0 ? <Fill text={say("Trades closed within a day made {a}. Trades held longer lost {b}.")} parts={{ a: <M v={s} />, b: <M v={l} said /> }} />
        : s < 0 && l > 0 ? <Fill text={say("Trades held longer than a day made {b}. Shorter ones lost {a}.")} parts={{ a: <M v={s} said />, b: <M v={l} /> }} />
        : used.length === 1 ? <Fill text={say("All of these trades were held for the same span: {span}.")} parts={{ span: name(best.key) }} />
        : <Fill text={say("Best: {best}, {a}. Most room to improve: {last}, {b}.")} parts={{ best: name(best.key), a: <M v={best.net} />, last: name(last.key), b: <M v={last.net} /> }} />,
      tip: () => <TipBox title={say("How long you hold")} hint={say("Click to look closer")} lines={used.map(h => ({ name: `${HELD[h.key]()} (${count(h.trades)})`, value: <><span className="font-normal text-muted-foreground">{say("{n}% won", { n: Math.round((h.wins / h.trades) * 100) })}</span> · <M v={h.net} /></> }))} />,
    },
    worst.trades > 0 && {
      id: "worst", icon: Flame, name: say("Your toughest trades"), href: trades("sort=net.asc"), to: page.trades,
      text: <Fill text={worst.trades === 1 ? say("Your toughest trade alone lost {a}.") : total.net < 0 && worst.net < total.net ? say("Just {n} trades lost {a}, more than your whole loss.") : say("Your {n} toughest trades lost {a}.")} parts={{ n: count(worst.trades), a: <M v={worst.net} said /> }} />,
      tip: () => besideTip(say("Your toughest trades"), say("Toughest trades"), worst, total),
    },
    liquidated.trades > 0 && {
      id: "liquidated", icon: Zap, name: say("Liquidations"), href: trades("result=liquidated&sort=net.asc"), to: page.trades,
      text: <Fill text={say("Liquidated trades: {n}. Together: {a}.")} parts={{ n: count(liquidated.trades), a: <M v={liquidated.net} /> }} />,
      tip: () => besideTip(say("Liquidations"), say("Liquidated"), liquidated, total),
    },
  ];
}
