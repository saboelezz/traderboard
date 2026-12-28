import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { Link, useLocation, useSearch } from "wouter";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowUpRight, BookmarkPlus, Brain, CalendarRange, Coins, FileText, ListOrdered, Receipt, Scale, SlidersHorizontal, X, ZoomIn, ZoomOut, type LucideIcon } from "lucide-react";
import { Liquidated } from "@/components/MoneyMoves";
import { namedHabit } from "@/lib/source";
import { CoinLogo } from "@/components/CoinLogo";
import { CoverageNote } from "@/components/Coverage";
import DateChooser from "@/components/DateChooser";
import { hover } from "@/components/FollowTip";
import { Bars, EveryTrade, HabitsOnce, NAMES, Panel, PickBar, STEPS, TimeBars, useRunning, type Item } from "@/components/Interactive";
import { logoSvg } from "@/components/Logo";
import { LAST_COL, ReportTable, Value, tableOf, type NameOf } from "@/components/ReportTable";
import SaveReport from "@/components/SaveReport";
import { HowTip, Inside, SumsTip, TradeTip, VersusTip, sumRows } from "@/components/Tips";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Skeleton } from "@/components/ui/skeleton";
import { CHART_STEPS, fits, slots, stepFor } from "@/lib/chart-build";
import { slotName, tick } from "@/lib/chart-names";
import { COMPANY } from "@/lib/company";
import { gapText, gapsOf, useCoverage } from "@/lib/coverage";
import { amt, currencyWord, moneyDec } from "@/lib/currency";
import { LatestTrades } from "@/components/LatestTrades";
import { around, DATE_KEYS, datesOf, daysText, isDay, localDay, named, rangeName, step as stepDates, type DateRange } from "@/lib/dates";
import { DIM_TITLES, useDimNames } from "@/lib/dim-names";
import { DIMS, HELD, SHOWN, crossFilter, keysFor, naturalStep, pick, sums, sumsBy, valueOf, type Dim, type Shown, type Sums } from "@/lib/explore";
import { getJson } from "@/lib/get-json";
import { PageHead } from "@/components/Panel";
import { useI18n } from "@/lib/i18n";
import { COLS, COL_IDS, KINDS, PLANS, daysBefore, factsOf, paidOnly, readView, viewOf, type ColId, type Facts, type Kind, type Layout, type Order, type ReportTrade, type View } from "@/lib/report";
import type { Doc, DocTable } from "@/lib/report-files";
import { sizeText } from "@/lib/forex";
import { listed as inWords, say, spanText, when, percent } from "@/lib/say";
import { openSource } from "@/lib/source-view";
import { useDates } from "@/lib/use-dates";
import { useTrades } from "@/lib/use-trades";
import { adds } from "@/lib/adds";
import { cards } from "@/lib/cards";
import { TradeSub } from "@/components/SortHead";
import { cn } from "@/lib/utils";

/**
 * Reports: ready-made ones and one the customer builds. A click on anything filters everything, numbers show their
 * trades, and what is on the page is what gets saved or shared (components/SaveReport.tsx).
 */
const REPORTS: Record<Kind, { icon: LucideIcon; name: string; about: string }> = {
  full: { icon: FileText, name: "Full report", about: "The whole picture: results, coins, habits and your best trades." },
  time: { icon: CalendarRange, name: "Results over time", about: "Day by day to quarter by quarter, with a running total." },
  coins: { icon: Coins, name: "Coins", about: "What each coin brought you, and when." },
  habits: { icon: Brain, name: "Habits", about: "How your habits, moods and plan show in the results." },
  costs: { icon: Receipt, name: "Fees", about: "What you pay each exchange, and how much of your gains it takes." },
  style: { icon: Scale, name: "How you trade", about: "Long or short, quick or patient, spot or futures." },
  trades: { icon: ListOrdered, name: "Every trade", about: "The full list, for your records or your accountant." },
  own: { icon: SlidersHorizontal, name: "Build your own", about: "Choose the rows, the columns and the numbers." },
};
const STORE = "tb_report";
/** From the address, else as it was left in this tab, else the full report. A view that is left can be taken back. */
function useView() {
  const search = useSearch(), asked = new URLSearchParams(search).get("view");
  const [state, setState] = useState<{ now: View; past: View[] }>(() => {
    let kept: string | null = null;
    try { kept = sessionStorage.getItem(STORE); } catch { /* private mode */ }
    return { now: readView(asked) ?? readView(kept) ?? viewOf("full"), past: [] };
  });
  useEffect(() => { try { sessionStorage.setItem(STORE, JSON.stringify(state.now)); } catch { /* private mode */ } }, [state.now]);
  const show = useCallback((v: View) => setState(s => ({ now: v, past: [...s.past, s.now].slice(-30) })), []);
  useEffect(() => { const v = readView(asked); if (v) show(v); }, [asked, show]);
  const change = useCallback((f: (v: View) => Partial<View>) => setState(s => ({ now: { ...s.now, ...f(s.now) }, past: [...s.past, s.now].slice(-30) })), []);
  const undo = useCallback(() => setState(s => (s.past.length ? { now: s.past[s.past.length - 1], past: s.past.slice(0, -1) } : s)), []);
  return { view: state.now, show, change, undo, canUndo: state.past.length > 0 };
}

/** A sentence, and what it is about: a click shows that everywhere. */
interface Said { text: string; on?: { d: "coin" | "habit" | "day"; k: string } | { shown: Shown } }
/** What a report says in sentences. `money` writes an amount without its sign, which the words carry. */
function sentences(f: Facts, days: string | null, money: (n: number) => string, habitName: (k: string) => string): Said[] {
  const out: Said[] = [{ on: { shown: "net" }, text: f.net >= 0 ? say("You finished [n|one trade|# trades] and made {amount} after fees.", { n: f.trades, amount: money(f.net) }) : say("You finished [n|one trade|# trades], and the result is {amount} down after fees.", { n: f.trades, amount: money(f.net) }) }];
  if (f.before != null && days) out.push({ text: f.net >= f.before ? say("That is {amount} better than {days}.", { amount: money(f.net - f.before), days }) : say("That is {amount} less than {days}.", { amount: money(f.net - f.before), days }) });
  if (f.best) out.push({ on: { d: "coin", k: f.best.key }, text: say("{coin} did best: {amount} from [n|one trade|# trades].", { coin: f.best.key, amount: money(f.best.net), n: f.best.trades }) });
  if (f.bestDay) out.push({ on: { d: "day", k: f.bestDay.day }, text: say("Your best day was {date}, with {amount}.", { date: when(`${f.bestDay.day}T12:00:00`, { day: "numeric", month: "long", year: "numeric" }), amount: money(f.bestDay.net) }) });
  if (f.calm && f.calm.net > 0) out.push({ on: { d: "habit", k: "" }, text: say("Your trades without a habit made {amount}.", { amount: money(f.calm.net) }) });
  if (f.habit) out.push({ on: { d: "habit", k: f.habit.key }, text: say("The most to win back is in “{habit}”: {amount} over [n|one trade|# trades].", { habit: habitName(f.habit.key), amount: money(f.habit.net), n: f.habit.trades }) });
  if (f.feeShare != null) out.push({ on: { shown: "fees" }, text: say("Fees were {amount}, which is {share} of what your winning trades made.", { amount: money(f.fees), share: percent(Math.round(f.feeShare * 100)) }) });
  return out;
}

type ListCol = "at" | "gross" | "fees" | "net" | "held";
const minutes = (t: ReportTrade) => (t.closedAt ? (Date.parse(t.closedAt) - Date.parse(t.at)) / 60_000 : null);
const listValue = (t: ReportTrade, c: ListCol) => (c === "at" ? Date.parse(t.at) : c === "held" ? minutes(t) ?? -1 : t[c]);
const price = (n: number | null) => (n == null ? "–" : n.toLocaleString("en-US", { maximumSignificantDigits: 8 }));
/** The figures under the ones that can be chosen for the charts. */
const MORE: ColId[] = ["factor", "avgWinNet", "avgLossNet"];
const MOST_ROWS = 1000;

export default function Reports() {
  const { t, lang, dir } = useI18n();
  const names = useDimNames();
  const [, go] = useLocation();
  const [range, setRange] = useDates();
  const { data: cover } = useCoverage();
  const { view, show, change, undo, canUndo } = useView();
  const { kind, picks, shown } = view, plan = PLANS[kind];
  const [orders, setOrders] = useState<Record<string, Order>>({});
  const [opened, setOpened] = useState<Record<string, ReadonlySet<string>>>({});
  const [list, setList] = useState<{ by: ListCol; up: boolean; most: number }>({ by: "at", up: false, most: 25 });

  const { trades: loaded, from: asked, isError, refetch } = useTrades(range.from, range.to);
  const before = useMemo(() => (range.preset === "all" ? null : daysBefore(range, stepDates(range, -1), localDay())), [range.from, range.to, range.preset]); // eslint-disable-line react-hooks/exhaustive-deps
  const { trades: earlier } = useTrades(before?.from ?? range.from, before?.to ?? range.to, !!before);

  const first = useMemo(() => (loaded ?? []).reduce((a, x) => (x.day < a ? x.day : a), range.to), [loaded, range.to]);
  const from = range.preset !== "custom" && first > asked ? first : asked, to = range.to;
  const step = view.step ? stepFor(from, to, view.step) : naturalStep(from, to);
  const keys = useMemo(() => keysFor(step), [step]);
  const { chosen, seen } = useMemo(() => crossFilter(loaded ?? [], picks, keys) as { chosen: ReportTrade[]; seen: Record<Dim, ReportTrade[]> }, [loaded, picks, keys]);
  const earlierChosen = useMemo(() => {
    if (!before || !earlier) return null;
    return crossFilter(earlier, { ...picks, time: undefined }, keys).chosen as ReportTrade[];
  }, [before, earlier, picks, keys]);
  const by = useMemo(() => Object.fromEntries(DIMS.map(d => [d, sumsBy(seen[d], keys[d])])) as Record<Dim, Map<string, Sums>>, [seen, keys]);
  const ps = useMemo(() => slots(from, to, step), [from, to, step]);
  const choices = useMemo(() => Object.fromEntries(DIMS.map(d => [d, [...new Set((loaded ?? []).map(keys[d]))]])) as Record<Dim, string[]>, [loaded, keys]);
  const slot = useMemo(() => new Map(ps.map(p => [p.key, { name: slotName(step, p), short: step === "week" && p.from !== p.to ? [p.from, p.to].map(d => tick(step, d).replace(/ /g, "\u00a0")).join(" – ") : tick(step, p.from) }])), [ps, step, lang]);
  const nameOf: NameOf = useCallback((d, k, short) => (d === "time" ? slot.get(k)?.[short ? "short" : "name"] ?? k : names(d, k)), [slot, lang]); // eslint-disable-line react-hooks/exhaustive-deps
  const pickTime = useCallback((l: string[], add: boolean) => change(v => ({ picks: pick(v.picks, "time", l, add) })), [change]);
  // Other dates start without the days that were picked.
  const dates = `${range.from}:${range.to}`, [was, setWas] = useState(dates);
  const [outer, setOuter] = useState<DateRange[]>([]);
  if (was !== dates) { setWas(dates); if (picks.time) change(v => ({ picks: { ...v.picks, time: undefined } })); }

  /** Mood and plan are the customer's own marks; without any there is nothing to show. */
  const unmarked = (d: Dim) => (d === "mood" || d === "plan") && !choices[d].some(Boolean);
  const layouts: Layout[] = kind === "own" ? [view.own] : plan.tables.filter(l => !unmarked(l.rows)).map(l => paidOnly(l, loaded ?? []));
  const usualOrder = (l: Layout): Order => { if (l.rows === "time") return { col: -1, up: false }; const c = l.cols.indexOf(shown); return { col: l.across ? LAST_COL : c < 0 ? Math.max(0, l.cols.indexOf("net")) : c, up: shown === "fees" && c >= 0 }; };
  const idOf = (l: Layout) => `${kind}:${l.rows}:${l.then}:${l.across}:${l.cols.join()}`;
  const orderOf = (l: Layout) => orders[idOf(l)] ?? usualOrder(l);
  const openOf = (l: Layout): ReadonlySet<string> => opened[idOf(l)] ?? new Set<string>();
  const titleOf = (l: Layout) => (l.rows === "time" ? say("Results over time") : say(DIM_TITLES[l.rows]));
  const listed = useMemo(() => [...chosen].sort((a, b) => (list.up ? 1 : -1) * (listValue(a, list.by) - listValue(b, list.by)) || b.id - a.id), [chosen, list.by, list.up]);
  const ends = useMemo(() => {
    const sorted = [...chosen].sort((a, b) => b.net - a.net);
    return { best: sorted.filter(x => x.net > 0).slice(0, 5), worst: sorted.filter(x => x.net < 0).slice(-5).reverse() };
  }, [chosen]);
  const facts = useMemo(() => factsOf(chosen, earlierChosen), [chosen, earlierChosen]);
  const habitName = (k: string) => names("habit", k);
  const words = chosen.length ? sentences(facts, before && daysText(before), n => amt(Math.abs(n)), habitName) : [];

  /** A report of one's own is called after what it shows. */
  const reportName = kind !== "own" ? say(REPORTS[kind].name) : [view.own.rows, view.own.across].filter(d => d != null).map(d => say(DIM_TITLES[d])).join(" · ");
  const active = DIMS.filter(d => picks[d]?.length);
  const click = (d: Dim) => (k: string, add: boolean) => change(v => ({ picks: pick(v.picks, d, [k], add) }));
  const clear = (d: Dim) => () => change(v => ({ picks: { ...v.picks, [d]: undefined } }));
  /** Into some days: a longer time gets new dates, a day opens its page. */
  const zoom = (a: string, b: string) => {
    if (a === b) return go(`/day/${a}`);
    setOuter(o => [...o, range]);
    change(v => ({ step: null, picks: { ...v.picks, time: undefined } }));
    setRange(named(a < from ? from : a, b > to ? to : b));
  };
  const zoomOut = () => { const last = outer[outer.length - 1]; setOuter(o => o.slice(0, -1)); change(v => ({ step: null, picks: { ...v.picks, time: undefined } })); setRange(last); };
  const about = (w: Said) => {
    const on = w.on;
    if (!on) return;
    if ("shown" in on) return change(() => ({ shown: on.shown }));
    const d: Dim = on.d === "day" ? "time" : on.d, k = on.d === "day" ? keys.time({ day: on.k } as ReportTrade) : on.k;
    change(v => ({ picks: pick(v.picks, d, [k], false) }));
  };
  const saidTip = (w: Said) => {
    const on = w.on;
    if (!on) return earlierChosen && before && <VersusTip title={say("Compare two periods")} names={[daysText(before), daysText({ from, to })]} rows={sumRows(sums(earlierChosen), sums(chosen))} />;
    if ("shown" in on) return <HowTip name={say(NAMES[on.shown])} m={on.shown} trades={chosen} hint={say("Show this in every chart")} />;
    const ts = chosen.filter(x => (on.d === "day" ? x.day === on.k : keys[on.d as "coin"](x) === on.k)), name = on.d === "day" ? when(`${on.k}T12:00:00`, { dateStyle: "full" }) : nameOf(on.d, on.k);
    return <SumsTip name={name} s={sums(ts)} all={chosen.length} hint={say("Click to see only these")}><Inside trades={ts} skip={[on.d === "day" ? "time" : on.d]} /></SumsTip>;
  };

  // ---- The same page as a description for the files ----
  const tradeTable = (ts: ReportTrade[], title: string, most = Infinity): DocTable => ({
    title, note: ts.length > most ? say("The first {n} of {all} trades. The Excel and CSV files have them all.", { n: most.toLocaleString("en-US"), all: ts.length.toLocaleString("en-US") }) : undefined,
    cols: [["Opened", "moment"], ["Closed", "moment"], ["Coin", "text"], ["Side", "text"], ["Market", "text"], ["Exchange", "text"], ["Size", "size"], ["Entry", "price"], ["Exit", "price"], ["Time held", "time"], ["Before fees", "money"], ["Fees", "money"], ["Net P&L", "money"], ["Habit", "text"]].map(([name, unit]) => ({ name: say(name), unit: unit as DocTable["cols"][number]["unit"] })),
    rows: ts.slice(0, most).map(x => ({ cells: [x.at, x.closedAt, x.symbol, names("side", x.side), names("market", x.market.toLowerCase()), names("exchange", x.exchange.toLowerCase()), x.size, x.entry, x.exit, minutes(x), x.gross, -x.fees, x.net, x.habit ? habitName(x.habit) : null] })),
  });
  const shortTrades = (ts: ReportTrade[], title: string): DocTable => ({
    title, cols: [["Opened", "moment"], ["Coin", "text"], ["Side", "text"], ["Market", "text"], ["Time held", "time"], ["Net P&L", "money"]].map(([name, unit]) => ({ name: say(name), unit: unit as DocTable["cols"][number]["unit"] })),
    rows: ts.map(x => ({ cells: [x.at, x.symbol, names("side", x.side), names("market", x.market.toLowerCase()), minutes(x), x.net] })),
  });
  const scopeOf = () => active.map(d => `${say(DIM_TITLES[d])}: ${inWords(picks[d]!.map(k => nameOf(d, k)))}`);
  const make = (hide: boolean): Doc => {
    const chart = sumsBy(chosen, keys.time), gaps = gapsOf(cover, "trades", from);
    // Without amounts the sentences say nothing, and the win rate is the chart to show.
    const m: Shown = hide && COLS[shown].unit === "money" ? "winRate" : shown;
    const money = (n: number) => (`${Math.abs(n).toLocaleString("en-US", { minimumFractionDigits: moneyDec(), maximumFractionDigits: moneyDec() })} ${currencyWord()}`);
    return {
      title: reportName, period: `${range.preset === "custom" ? "" : `${rangeName(range)} · `}${daysText({ from, to })}`, made: say("Made on {date}", { date: when(new Date(), { day: "numeric", month: "long", year: "numeric" }) }),
      file: `TraderBoard-${kind}-${from}_${to}`, lang, dir: dir === "rtl" ? "rtl" : "ltr", currency: currencyWord(), dec: moneyDec(), hide, scope: scopeOf(),
      figures: [...SHOWN, ...MORE].map(c => ({ name: say(COLS[c].name), unit: COLS[c].unit, v: COLS[c].of(chosen), before: earlierChosen?.length ? COLS[c].of(earlierChosen) : null })),
      words: chosen.length && !hide ? sentences(facts, before && daysText(before), money, habitName).map(w => w.text) : [],
      chart: { title: `${say(NAMES[m])} · ${say(DIM_TITLES.time)}`, unit: COLS[m].unit, points: ps.map(p => ({ name: slotName(step, p), short: tick(step, p.from), v: valueOf(chart.get(p.key), m) })) },
      tables: [
        ...layouts.map((l): DocTable => {
          const x = tableOf(l, chosen, keys, orderOf(l), nameOf), on = openOf(l);
          return { title: titleOf(l), cols: [{ name: say(DIM_TITLES[l.rows]), unit: "text" }, ...x.heads.map(h => ({ name: h.name, unit: COLS[h.col].unit }))],
            rows: x.rows.flatMap(r => [{ cells: [nameOf(l.rows, r.key), ...r.values] }, ...(l.then && on.has(r.key) ? x.under(r).map(u => ({ cells: [nameOf(l.then!, u.key), ...u.values], sub: true })) : [])]), total: [say("Total"), ...x.total] };
        }),
        ...(plan.list === "ends" ? [shortTrades(ends.best, say("Best trades")), shortTrades(ends.worst, say("Toughest trades"))] : plan.list === "all" ? [tradeTable(listed, say("Every trade"), MOST_ROWS)] : []),
      ],
      missing: gaps.map(gapText),
      foot: `TraderBoard Beta · ${COMPANY}`, logo: logoSvg("#0f1c37"),
    };
  };
  const datesPart: Record<string, string> = range.preset === "custom" ? { from: range.from, to: range.to } : { range: range.preset };
  const link = `/reports?${new URLSearchParams({ ...datesPart, view: JSON.stringify(view) })}`;

  // ---- Drawing ----
  const inside = (d: Dim) => (k: string) => <>{d === "habit" && <EveryTrade habit={k} trades={seen.habit} />}<Inside trades={seen[d].filter(x => keys[d](x) === k)} skip={[d]} /></>;
  const items = (d: Dim, order?: readonly string[]): Item[] => (order ?? choices[d]).map(k => ({ key: k, name: nameOf(d, k), icon: d === "coin" ? <CoinLogo symbol={k} size={16} /> : undefined }));
  const chart = (d: Dim, wide: boolean) => {
    if (kind !== "own" && unmarked(d) && !picks[d]?.length) return null;
    if (d !== "time") {
      const order = d === "held" ? (choices.held.includes("") ? [...HELD, ""] : HELD) : d === "side" ? ["long", "short"] : undefined;
      return <Panel key={d} title={say(DIM_TITLES[d])} active={!!picks[d]?.length} onClear={clear(d)} folds={kind === "full"}><Bars items={items(d, order)} by={by[d]} m={shown} picked={picks[d]} onPick={click(d)} fixed={!!order} wide={d === "habit"} inside={inside(d)} />{d === "habit" && <HabitsOnce trades={seen.habit} />}</Panel>;
    }
    return (
      <Panel key={d} title={`${say(NAMES[shown])} · ${say(DIM_TITLES.time)}`} active={!!picks.time?.length} onClear={clear("time")} className={wide ? "lg:col-span-2" : "lg:col-span-full"}
        right={<>
          {!!picks.time?.length && (() => { const mine = ps.filter(p => picks.time!.includes(p.key)); return mine.length > 0 && (mine.length > 1 || step !== "day") && <button type="button" onClick={() => zoom(mine[0].from, mine[mine.length - 1].to)} className={cn(small, "border-primary text-primary")}><ZoomIn className="h-3.5 w-3.5" />{say("Zoom in")}</button>; })()}
          {outer.length > 0 && <button type="button" onClick={zoomOut} className={small}><ZoomOut className="h-3.5 w-3.5" />{say("Zoom out")}</button>}
          <span className="seg" role="group" aria-label={say("Show by")}>{CHART_STEPS.map(s => (
          <button key={s} type="button" disabled={!fits(from, to, s)} aria-pressed={step === s} title={fits(from, to, s) ? undefined : say("Too many points for this time. Choose a shorter time.")}
            onClick={() => change(v => ({ step: s, picks: { ...v.picks, time: undefined } }))} className={cn("rounded px-2 py-0.5 text-xs disabled:cursor-not-allowed disabled:opacity-40", step === s ? "bg-primary text-primary-foreground" : "text-muted-foreground enabled:hover:bg-muted")}>{say(STEPS[s])}</button>
        ))}</span></>}>
        <TimeBars ps={ps} by={by.time} m={shown} step={step} picked={picks.time} onPick={pickTime} onOpen={p => zoom(p.from, p.to)} inside={inside("time")} />
      </Panel>
    );
  };
  const small = "inline-flex items-center gap-1 rounded-full border border-border bg-card px-2.5 py-0.5 text-xs font-medium transition-colors enabled:hover:border-primary/50 enabled:hover:text-primary disabled:opacity-40";
  const charts = kind === "own" ? (view.own.rows === "time" ? ["time" as Dim] : ["time" as Dim, view.own.rows]) : plan.charts;

  return (
    <div className="space-y-4">
      <PageHead icon={FileText} title={t("nav.reports")} question={say("Click anything to look closer, then save or share what you see.")}>
        <div className="flex max-md:flex-wrap items-center gap-2"><SavedReports view={view} range={range} name={reportName} onOpen={(v, r) => { if (r) setRange(r); show(v); go("/reports", { replace: true }); }} />
          <SaveReport make={make} trades={() => tradeTable(listed, say("Every trade"))} link={link} disabled={!chosen.length} /></div>
      </PageHead>

      <div role="group" aria-label={t("nav.reports")} className="grid grid-cols-4 gap-2 max-md:gap-1.5 xl:grid-cols-8">
        {KINDS.map(k => { const { icon: Icon, name, about } = REPORTS[k], on = k === kind; return (
          <button key={k} type="button" data-report={k} aria-pressed={on} title={say(about)} onClick={() => { if (!on) show(viewOf(k, view)); }}
            className={cn("flex min-h-16 flex-col items-center justify-center gap-1.5 rounded-xl border bg-card px-2 py-2.5 text-center text-xs font-medium leading-tight max-md:min-w-0 max-md:gap-1 max-md:px-1 max-md:py-1.5 max-md:text-[11px] max-md:[overflow-wrap:anywhere]", on ? "border-primary bg-primary text-primary-foreground" : "border-border text-foreground")}>
            <Icon className={cn("h-4 w-4", on ? "" : "text-primary")} />{say(name)}
          </button>); })}
      </div>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-2"><DateChooser value={range} onChange={r => { setOuter([]); setRange(r); }} /><p className="text-sm text-muted-foreground">{say(REPORTS[kind].about)}</p></div>
      <CoverageNote group="trades" from={range.from} />

      {isError ? <div className="space-y-3 rounded-xl border border-border p-6 text-sm"><p>{say("Your trades could not be loaded.")}</p><Button size="sm" variant="outline" onClick={() => void refetch()}>{say("Try again")}</Button></div>
        : !loaded ? <Skeleton className="h-[32rem] rounded-xl" />
        : !loaded.length ? <LatestTrades dates={range} onGo={d => { setOuter([]); setRange(around(range, d)); }}><p className="rounded-xl border border-border bg-card p-6 text-sm">{say("No finished trades in these dates. Choose a longer time above.")}</p></LatestTrades> : <>
          <PickBar picks={picks} nameOf={nameOf} onRemove={(d, k) => (k == null ? clear(d)() : click(d)(k, true))} undo={undo} canUndo={canUndo} reset={() => change(() => ({ picks: {}, step: null }))} canReset={!!active.length} />

          <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
            {SHOWN.map(m => <Figure key={m} col={m} trades={chosen} v={COLS[m].of(chosen)} before={earlierChosen?.length ? COLS[m].of(earlierChosen) : null} on={shown === m} onClick={() => change(() => ({ shown: m }))} />)}
            {MORE.map(m => <Figure key={m} col={m} trades={chosen} v={COLS[m].of(chosen)} before={earlierChosen?.length ? COLS[m].of(earlierChosen) : null}
              onClick={() => openSource({ name: say(COLS[m].name), measure: m as "factor", from, to, where: active.length ? { ids: chosen.map(x => x.id) } : undefined })} />)}
          </div>

          {(kind === "full" || kind === "time") && words.length > 0 && (
            <section className="rounded-xl border border-border bg-card p-4" aria-label={say("In short")}>
              <h2 className="mb-1.5 text-sm font-semibold">{say("In short")}</h2>
              <ul data-dense="" className="grid gap-x-8 gap-y-1 text-sm lg:grid-cols-2">{words.map(w => <li key={w.text} className="flex items-start gap-2"><span aria-hidden className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-primary" />{w.on ? <button type="button" data-said onClick={() => about(w)} {...hover(() => saidTip(w))} className="rounded text-start hover:text-primary hover:underline hover:decoration-dotted hover:underline-offset-4">{w.text}</button> : <span className="tipped" {...hover(() => saidTip(w))}>{w.text}</span>}</li>)}</ul>
            </section>
          )}

          {kind === "own" && <Builder own={view.own} onChange={own => change(() => ({ own }))} />}
          <div className="grid gap-3 lg:grid-cols-2 xl:grid-cols-3">{charts.map(d => chart(d, charts.length > 1))}</div>
          {layouts.map(l => <ReportTable key={idOf(l)} folds={kind === "full" && l.rows === "time"} title={titleOf(l)} layout={l} trades={seen[l.rows]} chosen={chosen} keys={keys} order={orderOf(l)} onOrder={o => setOrders(x => ({ ...x, [idOf(l)]: o }))}
            open={openOf(l)} onOpen={(ks, on) => setOpened(x => { const next = new Set(x[idOf(l)]); ks.forEach(k => (on ? next.add(k) : next.delete(k))); return { ...x, [idOf(l)]: next }; })}
            picked={picks[l.rows]} onPick={click(l.rows)} onPickIn={(k, u) => change(v => ({ picks: { ...v.picks, [l.rows]: [k], [l.then!]: [u] } }))} nameOf={nameOf} dates={{ from, to }} />)}

          {kind === "habits" && (unmarked("mood") || unmarked("plan")) && <p className="rounded-xl border border-dashed border-border px-4 py-3 text-sm text-muted-foreground">{say("Mark your mood and plan on a trade, and this report shows what they bring you.")}</p>}

          {plan.list === "ends" && <div className="grid gap-3 lg:grid-cols-2">{([["Best trades", ends.best], ["Toughest trades", ends.worst]] as const).map(([name, ts]) => ts.length > 0 && (
            <section key={name} aria-label={say(name)} className="rounded-xl border border-border bg-card p-3"><h3 className="mb-1 text-sm font-semibold">{say(name)}</h3>
              <ul className="divide-y divide-border/60 text-sm">{ts.map(x => (
                <li key={x.id}><Link href={`/trade/${x.id}`} {...hover(() => <TradeTip t={x} hint={say("Click to open the trade")} />)} className="flex items-center gap-2 rounded px-1.5 py-1.5 hover:bg-muted max-md:min-h-10">
                  <CoinLogo symbol={x.coin} size={18} /><bdi className="font-medium">{x.coin}</bdi><span className="text-xs text-muted-foreground">{names("side", x.side)} · {when(x.at, { day: "numeric", month: "short", year: "numeric" })}{x.closedAt && ` · ${spanText(minutes(x)!)}`}</span>
                  <Value unit="money" v={x.net} className="ms-auto font-semibold" /><ArrowUpRight className="h-4 w-4 text-primary rtl:-scale-x-100" />
                </Link></li>))}</ul></section>))}</div>}

          {plan.list === "all" && (
            <section aria-label={say("Every trade")} className="rounded-xl border border-border bg-card p-3">
              <h3 className="mb-1 text-sm font-semibold">{say("The {n} trades behind this", { n: chosen.length.toLocaleString("en-US") })}</h3>
              <div className="overflow-x-auto"><table ref={cards} className="cards w-full text-sm">
                <thead className="border-b border-border text-xs text-muted-foreground"><tr>
                  {([["Opened", "at"], ["Coin"], ["Side"], ["Market"], ["Size"], ["Entry / exit"], ["Time held", "held"], ["Habit"], ["Before fees", "gross"], ["Fees", "fees"], ["Net P&L", "net"]] as [string, ListCol?][]).map(([name, c]) => {
                    const end = ["Size", "Entry / exit", "Time held", "Before fees", "Fees", "Net P&L"].includes(name), on = list.by === c && !!c;
                    return <th key={name} scope="col" className={cn("whitespace-nowrap px-2 py-2 font-medium", end ? "text-end" : "text-start")} aria-sort={!c ? undefined : on ? (list.up ? "ascending" : "descending") : "none"}>
                      {c ? <button type="button" title={say("Sort")} onClick={() => setList(l => ({ ...l, by: c, up: l.by === c ? !l.up : false }))} className={cn("hover:text-foreground", on && "text-foreground")}>{say(name)}{on ? (list.up ? " ↑" : " ↓") : ""}</button> : say(name)}</th>;
                  })}<th className="w-9"><span className="sr-only">{say("Open")}</span></th></tr></thead>
                <tbody>{listed.slice(0, list.most).map(x => {
                  const cell = (d: Dim, body: ReactNode) => <button type="button" onClick={e => click(d)(keys[d](x), adds(e))} className="rounded px-1 text-start leading-tight hover:bg-primary/10 hover:text-primary">{body}</button>;
                  return (
                    <tr key={x.id} {...hover(() => <TradeTip t={x} hint={say("Click a coin, side, market or habit to show only those.")} />)} className="border-b border-border/50 hover:bg-muted/50">
                      <td className="whitespace-nowrap px-2 py-1.5">{when(x.at, { day: "numeric", month: "short", year: "numeric" })}</td>
                      <td className="card-lead whitespace-nowrap px-1 py-1">{cell("coin", <><CoinLogo symbol={x.coin} size={16} className="me-1.5" /><bdi>{x.coin}</bdi></>)}</td>
                      <td className="px-1 py-1">{cell("side", names("side", x.side))}</td><td className="px-1 py-1">{cell("market", names("market", x.market.toLowerCase()))}</td>
                      <td className="px-2 py-1 text-end"><bdi dir="ltr" className="tabular-nums">{x.lots ? sizeText(x.size ?? 0, x.lots) : price(x.size)}</bdi></td>
                      <td className="px-2 py-1 text-end text-xs leading-4"><bdi dir="ltr" className="block tabular-nums">{price(x.entry)}</bdi><bdi dir="ltr" className="block tabular-nums text-muted-foreground">{price(x.exit)}</bdi></td>
                      <td className="whitespace-nowrap px-2 py-1 text-end">{x.closedAt ? spanText(minutes(x)!) : "–"}</td>
                      <td className="px-1 py-1 text-xs text-muted-foreground">{x.habit && x.habit !== "liquidated" ? cell("habit", habitName(x.habit)) : <span className="px-1">{namedHabit(x) ? habitName(namedHabit(x)!) : "–"}</span>}</td>
                      {[x.gross, -x.fees, x.net].map((v, i) => <td key={i} className={cn("whitespace-nowrap px-2 py-1 text-end", i === 2 && "card-net font-semibold")}>{i === 1 && x.liquidated && <Liquidated className="me-1" />}<Value unit="money" v={v} /></td>)}
                      <td className="card-link py-1 text-center"><Link href={`/trade/${x.id}`} aria-label={say("Open this trade")} className="inline-block rounded p-1 text-primary hover:bg-primary/10"><ArrowUpRight className="h-4 w-4 rtl:-scale-x-100" /></Link></td>
                      <TradeSub side={names("side", x.side)} at={x.at} />
                    </tr>);
                })}</tbody></table></div>
              {listed.length > list.most && <button type="button" onClick={() => setList(l => ({ ...l, most: l.most + 100 }))} className="mt-2 text-sm font-medium text-primary hover:underline">{say("Show more")}</button>}
            </section>
          )}
          {!chosen.length && <p className="text-sm text-muted-foreground">{say("No trades match all of these choices.")}</p>}
        </>}
    </div>
  );
}

/** One figure, with the same days before under it. A click shows it in every chart, or where it comes from. */
function Figure({ col, v, before, on, onClick, trades }: { trades: ReportTrade[]; col: ColId; v: number | null; before: number | null; on?: boolean; onClick: () => void }) {
  const run = useRunning(v), { unit, name } = COLS[col];
  return (
    <button type="button" onClick={onClick} aria-pressed={on} data-figure={col} {...hover(() => <HowTip name={say(name)} m={col as "net"} trades={trades} before={before} hint={on == null ? say("Click to look closer") : on ? undefined : say("Show this in every chart")} />)}
      className={cn("rounded-xl border bg-card px-3 py-2.5 text-start", on ? "border-primary ring-1 ring-primary/40" : "border-border")}>
      <span className="block text-xs text-muted-foreground">{say(name)}</span>
      <Value unit={unit} v={run} className="block text-xl font-bold leading-7" />
      <span className="block h-4 text-[11px] text-muted-foreground">{before != null && <>{say("Before")}: <Value unit={unit} v={before} /></>}</span>
    </button>
  );
}

function Builder({ own, onChange }: { own: Layout; onChange: (l: Layout) => void }) {
  const dims = (not: (Dim | null)[]) => DIMS.filter(d => !not.includes(d));
  const choose = (label: string, value: Dim | null, list: Dim[], none: string | null, set: (d: Dim | null) => void) => (
    <label className="flex flex-col gap-1 text-xs text-muted-foreground">{label}
      <select value={value ?? ""} onChange={e => set((e.target.value || null) as Dim | null)} className="h-9 rounded-md border border-border bg-background px-2 text-sm text-foreground">
        {none && <option value="">{none}</option>}{list.map(d => <option key={d} value={d}>{say(DIM_TITLES[d])}</option>)}
      </select></label>
  );
  const toggle = (c: ColId) => {
    // Split across the top there is room for one number only.
    if (own.across) return onChange({ ...own, cols: [c] });
    const cols = own.cols.includes(c) ? own.cols.filter(x => x !== c) : COL_IDS.filter(x => x === c || own.cols.includes(x));
    if (cols.length) onChange({ ...own, cols });
  };
  return (
    <section aria-label={say("Build your own")} className="space-y-3 rounded-xl border border-primary/40 bg-card p-4">
      <div className="grid gap-3 sm:grid-cols-3">
        {choose(say("Each row is"), own.rows, dims([]), null, d => d && onChange({ ...own, rows: d, then: own.then === d ? null : own.then, across: own.across === d ? null : own.across }))}
        {choose(say("A row opens into"), own.then, dims([own.rows, own.across]), say("Nothing"), d => onChange({ ...own, then: d }))}
        {choose(say("Columns split by"), own.across, dims([own.rows, own.then]), say("Nothing"), d => onChange({ ...own, across: d, cols: d ? [own.cols.includes("net") ? "net" : own.cols[0]] : own.across ? PLANS.own.tables[0].cols : own.cols }))}
      </div>
      <div><p className="mb-1.5 text-xs text-muted-foreground">{own.across ? say("Number to show") : say("Numbers to show")}</p>
        <div className="flex flex-wrap gap-1.5">{COL_IDS.filter(c => c !== "running" || (own.rows === "time" && !own.across)).map(c => (
          <button key={c} type="button" aria-pressed={own.cols.includes(c)} onClick={() => toggle(c)} className={cn("rounded-full border px-2.5 py-1 text-xs transition-colors", own.cols.includes(c) ? "border-primary bg-primary text-primary-foreground" : "border-border hover:border-primary/60")}>{say(COLS[c].name)}</button>))}</div></div>
    </section>
  );
}

interface Saved { name: string; view: string }
/** Reports kept under a name, with their dates: "last month" stays last month. */
function SavedReports({ view, range, name, onOpen }: { view: View; range: DateRange; name: string; onOpen: (v: View, r: DateRange | null) => void }) {
  const client = useQueryClient(), key = ["reports-saved"], [open, setOpen] = useState(false), [text, setText] = useState("");
  const { data } = useQuery<{ reports: Saved[] }>({ queryKey: key, queryFn: () => getJson("/api/reports/saved"), staleTime: 60_000 });
  const list = data?.reports ?? [];
  const save = useMutation({
    mutationFn: async (reports: Saved[]) => { const r = await fetch("/api/reports/saved", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ reports }) }); if (!r.ok) throw new Error(String(r.status)); return r.json(); },
    onSuccess: d => client.setQueryData(key, d),
  });
  const dates = range.preset === "custom" ? { from: range.from, to: range.to } : { preset: range.preset };
  const add = () => { const n = (text.trim() || name).slice(0, 60); save.mutate([...list.filter(r => r.name !== n), { name: n, view: JSON.stringify({ ...view, dates }) }].slice(-30), { onSuccess: () => setText("") }); };
  const start = (r: Saved) => {
    const v = readView(r.view);
    if (!v) return;
    const d = (JSON.parse(r.view) as { dates?: { preset?: string; from?: string; to?: string } }).dates, preset = DATE_KEYS.find(k => k === d?.preset);
    onOpen(v, preset ? datesOf(preset) : isDay(d?.from) && isDay(d?.to) ? named(d.from, d.to) : null);
    setOpen(false);
  };
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild><Button variant="outline" size="sm" className="gap-1.5"><BookmarkPlus className="h-4 w-4" />{say("My reports")}{list.length > 0 && <span className="text-xs text-muted-foreground">{list.length}</span>}</Button></PopoverTrigger>
      <PopoverContent align="end" className="w-80 space-y-3">
        <form onSubmit={e => { e.preventDefault(); add(); }} className="space-y-1.5">
          <label className="block text-xs font-semibold text-muted-foreground" htmlFor="report-name">{say("Keep this report as")}</label>
          <div className="flex gap-1.5"><input id="report-name" value={text} maxLength={60} onChange={e => setText(e.target.value)} placeholder={name} className="h-9 min-w-0 flex-1 rounded-md border border-border bg-background px-2 text-sm" /><Button type="submit" size="sm" disabled={save.isPending}>{say("Keep")}</Button></div>
          {save.isError && <p role="alert" className="text-xs text-destructive">{say("That did not work. Please try again.")}</p>}
        </form>
        {list.length > 0 ? <ul className="max-h-64 space-y-0.5 overflow-y-auto">{list.map(r => (
          <li key={r.name} className="flex items-center gap-1"><button type="button" onClick={() => start(r)} className="min-w-0 flex-1 truncate rounded-md px-2 py-1.5 text-start text-sm hover:bg-primary/10 hover:text-primary"><bdi>{r.name}</bdi></button>
            <button type="button" aria-label={say("Remove {name}", { name: r.name })} onClick={() => save.mutate(list.filter(x => x.name !== r.name))} className="rounded p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"><X className="h-3.5 w-3.5" /></button></li>))}</ul>
          : <p className="text-xs text-muted-foreground">{say("Reports you keep are here on every device, with their filters and dates.")}</p>}
      </PopoverContent>
    </Popover>
  );
}
