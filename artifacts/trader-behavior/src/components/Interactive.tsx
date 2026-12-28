import { Fragment, createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Link, useLocation } from "wouter";
import { ArrowUpRight, Maximize2, RotateCcw, Undo2, X, ZoomIn, ZoomOut } from "lucide-react";
import { Liquidated } from "@/components/MoneyMoves";
import { CoinLogo } from "@/components/CoinLogo";
import { Fees } from "@/components/FeeParts";
import { hover } from "@/components/FollowTip";
import { Ltr, Money, pct } from "@/components/MoneyBoard";
import { ariaSort, SortButton, TradeSub } from "@/components/SortHead";
import { HowTip, Inside, SumsTip, TradeTip } from "@/components/Tips";
import { LatestTrades } from "@/components/LatestTrades";
import { around, type DateRange } from "@/lib/dates";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useBoardText } from "@/lib/board-text";
import { CHART_STEPS, fits, slots, stepFor, type ChartStep } from "@/lib/chart-build";
import { slotName, tick } from "@/lib/chart-names";
import { amt, numberStyle, scaleAmt } from "@/lib/currency";
import { DIM_TITLES, useDimNames } from "@/lib/dim-names";
import { sorted, type Sort, type SortValue } from "@/lib/sort";
import { namedHabit, type SourceTrade } from "@/lib/source";
import { openSource } from "@/lib/source-view";
import {
  DIMS, HELD, SHOWN, axis, crossFilter, keysFor, naturalStep, pick, ranked, sums, sumsBy, valueOf,
  type Dim, type ExploreTrade, type Picks, type Shown, type Sums,
} from "@/lib/explore";
import { say, spanText, when } from "@/lib/say";
import { useHistory } from "@/lib/use-history";
import { useTrades } from "@/lib/use-trades";
import { adds } from "@/lib/adds";
import { cards, fold, isPhone } from "@/lib/cards";
import { cn } from "@/lib/utils";

/**
 * The Interactive tab: every bar, name and row can be clicked, and everything else on the page follows at once.
 * All of it is worked out here from one list of trades (lib/explore.ts), so a click never waits for the server.
 */
interface View { picks: Picks; shown: Shown; step: ChartStep | null; zoom: { from: string; to: string }[] }
const START: View = { picks: {}, shown: "net", step: null, zoom: [] };
const read = (x: unknown): View | null => {
  const v = x as View | null;
  return v && SHOWN.includes(v.shown) && Array.isArray(v.zoom) && typeof v.picks === "object" && v.picks !== null
    && Object.entries(v.picks).every(([k, list]) => DIMS.includes(k as Dim) && Array.isArray(list)) && (v.step === null || CHART_STEPS.includes(v.step)) ? v : null;
};
export const NAMES: Record<Shown, string> = { net: "Net P&L", trades: "Trades", winRate: "Win rate", avg: "Average trade", fees: "Fees" };
export const STEPS: Record<ChartStep, string> = { day: "Day", week: "Week", month: "Month", quarter: "Quarter" };
const whole = (n: number) => Math.round(n).toLocaleString("en-US");
const Figure = ({ m, v, className }: { m: Shown; v: number | null; className?: string }) =>
  v == null ? <span className={className}>–</span> : m === "trades" ? <Ltr className={className}>{whole(v)}</Ltr> : m === "winRate" ? <Ltr className={className}>{pct(v)}</Ltr> : <Money v={v} className={className} />;
export const colourOf = (m: Shown, v: number) => (m === "net" || m === "avg" ? (v >= 0 ? "var(--up-500)" : "var(--down-500)") : m === "fees" ? "var(--series-2)" : "var(--series-1)");
const calm = () => typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;

/** A number that runs to its new value instead of jumping. */
export function useRunning(target: number | null): number | null {
  const [v, setV] = useState(target);
  const from = useRef(target);
  useEffect(() => {
    const start = from.current;
    if (target == null || start == null || start === target || calm()) { from.current = target; setV(target); return; }
    const t0 = performance.now();
    let id = requestAnimationFrame(function step(now) {
      const p = Math.min(1, (now - t0) / 350), at = p === 1 ? target : start + (target - start) * (1 - (1 - p) ** 3);
      from.current = at; setV(at);
      if (p < 1) id = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(id);
  }, [target]);
  return v;
}

/** The hover box of a bar, a name or a row that stands for some trades. `all` is how many there are beside them. */
export const tipFor = (name: ReactNode, s: Sums | undefined, hint: string, inside?: () => ReactNode, all?: number) =>
  hover(() => <SumsTip name={name} s={s} all={all} hint={hint}>{inside?.()}</SumsTip>);

/** A chart can fill the window; what is in it then draws itself larger. */
const Big = createContext(false);
export function Panel({ title, active, onClear, right, children, className, folds }: { /** Starts closed on a phone. */ folds?: boolean; title: ReactNode; active: boolean; onClear: () => void; right?: ReactNode; children: ReactNode; className?: string }) {
  const [big, setBig] = useState(false);
  useEffect(() => {
    if (!big) return;
    const key = (e: KeyboardEvent) => { if (e.key === "Escape" && !e.defaultPrevented) setBig(false); };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [big]);
  const box = (large: boolean) => (
    <section ref={folds && !large ? fold : undefined} aria-label={typeof title === "string" ? title : undefined} data-panel className={cn(folds && !large && "fold", "group/panel rounded-xl border bg-card p-3 transition-colors duration-300", active ? "border-primary/70" : "border-border", large ? "fixed inset-6 max-md:inset-2 max-md:p-3 z-50 overflow-auto p-6 shadow-2xl animate-in fade-in-0 zoom-in-95 duration-150 motion-reduce:animate-none" : className)}>
      <div className="mb-2 flex min-h-7 items-center gap-2 max-md:flex-wrap">
        <h3 className={cn("font-semibold", large ? "text-lg" : "text-sm")}>{title}</h3>
        {active && <button type="button" onClick={onClear} className="inline-flex items-center gap-0.5 rounded-full bg-primary/10 px-2 py-0.5 text-[11px] font-medium text-primary hover:bg-primary/20">{say("Clear")}<X className="h-3 w-3" /></button>}
        <div className="ms-auto flex items-center gap-1">{right}
          <button type="button" data-enlarge onClick={() => setBig(!large)} aria-label={large ? say("Close") : say("Expand")} title={large ? say("Close (Esc)") : say("Expand")}
            className={cn("rounded p-1 text-muted-foreground transition-opacity hover:bg-muted hover:text-foreground focus-visible:opacity-100", !large && "opacity-0 group-hover/panel:opacity-100 [@media(hover:none)]:opacity-60")}>{large ? <X className="h-4 w-4" /> : <Maximize2 className="h-3.5 w-3.5" />}</button>
        </div>
      </div>
      <Big.Provider value={large}>{children}</Big.Provider>
    </section>
  );
  return <>{box(false)}{big && createPortal(<><div aria-hidden className="fixed inset-0 z-50 bg-background/70 backdrop-blur-sm" onClick={() => setBig(false)} />{box(true)}</>, document.body)}</>;
}

/** What was clicked, each with an ✕, and the way back. */
export function PickBar({ picks, nameOf, onRemove, undo, canUndo, reset, canReset, hint, children }: {
  picks: Picks; nameOf: (d: Dim, k: string) => string; onRemove: (d: Dim, k: string | null) => void; undo: () => void; canUndo: boolean; reset: () => void; canReset: boolean; hint?: string;
  /** Menus to choose from, in the place of the hint. Their buttons name what was chosen. */ children?: ReactNode;
}) {
  const active = DIMS.filter(d => picks[d]?.length && (!children || d === "time"));
  const small = "inline-flex items-center gap-1 rounded-full border border-border bg-card px-2.5 py-0.5 text-xs font-medium transition-colors enabled:hover:border-primary/50 enabled:hover:text-primary disabled:opacity-40";
  return (
    <div className="flex min-h-8 flex-wrap items-center gap-1.5 text-sm" aria-live="polite">
      {children}
      {active.length === 0 && !children && <span className="text-muted-foreground">{hint ?? say("Click any bar, coin or habit. Everything else follows. Hold Ctrl to choose several.")}</span>}
      {active.flatMap(d => (picks[d]!.length > 3 ? [{ d, k: null as string | null, text: `${say(DIM_TITLES[d])}: ${say("{n} chosen", { n: picks[d]!.length })}` }]
        : picks[d]!.map(k => ({ d, k: k as string | null, text: nameOf(d, k) })))).map(({ d, k, text }) => (
        <button key={`${d}:${k}`} type="button" onClick={() => onRemove(d, k)} aria-label={say("Remove {name}", { name: text })}
          className="inline-flex items-center gap-1 rounded-full bg-primary px-2.5 py-1 text-xs font-medium text-primary-foreground hover:bg-primary/85">{text}<X className="h-3 w-3" /></button>
      ))}
      <span className="ms-auto flex items-center gap-1.5">
        <button type="button" onClick={undo} disabled={!canUndo} className={small}><Undo2 className="h-3.5 w-3.5" />{say("Undo")}</button>
        <button type="button" onClick={reset} disabled={!canReset} className={small}><RotateCcw className="h-3.5 w-3.5" />{say("Show all")}</button>
      </span>
    </div>
  );
}

/** Under a list of habits: a trade counts once here, but under every habit it shows on Review. Only where that makes a difference. */
export function HabitsOnce({ trades }: { trades: ExploreTrade[] }) {
  const n = trades.filter(t => (t.habits?.length ?? 0) > 1).length;
  return n > 0 && <p className="mt-2 text-[11px] leading-4 text-muted-foreground">{say("[n|One trade shows|# trades show] more than one habit. Here each trade counts once, under its first habit, so the bars add up. In Behavior it counts under every habit it shows.", { n })}</p>;
}
/** In a habit's hover box: what all trades showing it made, also those counted under another habit. The figure Behavior gives. */
export function EveryTrade({ habit, trades }: { habit: string; trades: ExploreTrade[] }) {
  const mine = trades.filter(t => t.habits?.includes(habit));
  if (!habit || mine.length === trades.filter(t => t.habit === habit).length) return null;
  return <p className="flex justify-between gap-4 border-t border-border pt-1.5"><span className="text-muted-foreground">{say("With the trades counted under another habit")} ({whole(mine.length)})</span><Money v={mine.reduce((a, t) => a + t.net, 0)} className="font-medium" /></p>;
}

const ROW = isPhone() ? 40 : 30; // room for a thumb
export interface Item { key: string; name: string; icon?: ReactNode }
/** Bars lying down, one per item. Rows slide to their new place and bars grow or shrink when anything is clicked. */
export function Bars({ items, by, m, picked, onPick, fixed, wide, rows: few = 8, inside }: {
  items: Item[]; by: Map<string, Sums>; m: Shown; picked: string[] | undefined; onPick: (key: string, more: boolean) => void; fixed?: boolean; wide?: boolean; rows?: number; inside?: (key: string) => ReactNode;
}) {
  const rows = useContext(Big) ? Math.max(few, Math.floor((window.innerHeight - 170) / ROW)) : few;
  const all = [...by.values()].reduce((a, s) => a + s.trades, 0);
  const live = items.filter(i => by.has(i.key) || picked?.includes(i.key));
  const v = (i: Item) => valueOf(by.get(i.key), m);
  const long = live.length > rows, order = live.map(i => i.key);
  const place = new Map((fixed ? order : ranked(order, by, m, long)).map((k, n) => [k, n]));
  const { low, high } = axis(live.map(v));
  const at = (x: number) => ((x - low) / (high - low)) * 100;
  if (!live.length) return <p className="py-3 text-sm text-muted-foreground">{say("No trades")}</p>;
  return (
    <div className={cn("overflow-x-hidden", long ? "overflow-y-auto" : "overflow-y-hidden")} style={{ maxHeight: rows * ROW, "--amount": numberStyle() === "short" ? "3.25rem" : "5.75rem" } as CSSProperties}>
      <ul className="relative transition-[height] duration-300 motion-reduce:transition-none" style={{ height: live.length * ROW }}>
        {live.map(i => {
          const n = v(i) ?? 0, on = picked?.includes(i.key), dim = !!picked?.length && !on;
          return (
            <li key={i.key} className="absolute inset-x-0 transition-[transform,opacity] duration-300 ease-out motion-reduce:transition-none"
              style={{ height: ROW, transform: `translateY(${place.get(i.key)! * ROW}px)`, opacity: dim ? 0.4 : 1 }}>
              <button type="button" aria-pressed={!!on} onClick={e => onPick(i.key, adds(e))}
                {...tipFor(i.name, by.get(i.key), on ? say("Click again to clear") : say("Click to filter. Hold Ctrl to add."), inside && (() => inside(i.key)), all)}
                className={cn("grid h-[28px] max-md:h-10 w-full items-center gap-2 rounded-md px-1.5 text-start text-xs transition-colors hover:bg-muted", wide ? "grid-cols-[minmax(0,60%)_minmax(0,1fr)_var(--amount)] max-md:grid-cols-[minmax(0,50%)_minmax(0,1fr)_var(--amount)]" : "grid-cols-[minmax(0,36%)_minmax(0,1fr)_var(--amount)]", on && "bg-primary/10 ring-1 ring-inset ring-primary/60")}>
                <span className="flex min-w-0 items-center gap-1.5">{i.icon}<span className="line-clamp-2 leading-[14px] max-md:line-clamp-3 max-md:leading-[13px]">{i.name}</span></span>
                <span aria-hidden className="relative h-3.5">
                  {low < 0 && high > 0 && <span className="absolute inset-y-[-4px] w-px bg-border transition-[left] duration-300" style={{ left: `${at(0)}%` }} />}
                  <span className="absolute inset-y-0 rounded-sm transition-[left,width,background-color] duration-300 ease-out motion-reduce:transition-none"
                    style={{ left: `${at(Math.min(0, n))}%`, width: `${Math.max(n === 0 ? 0 : 0.8, at(Math.max(0, n)) - at(Math.min(0, n)))}%`, background: colourOf(m, n) }} />
                </span>
                <span className="text-end font-medium"><Figure m={m} v={v(i)} /></span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export interface Slot { key: string; from: string; to: string }
/** Standing bars over time, of anything. Click one, drag across several, or double-click to go deeper. */
export function Columns({ ps, value, colour, text, name, short, body, picked, onPick, onOpen, line, faint, labels = 9, height = "h-56", single }: {
  ps: Slot[]; value: (key: string) => number | null; colour: (v: number, key: string) => string; text: (v: number) => string; name: (p: Slot) => string; short: (p: Slot) => string; body: (p: Slot) => ReactNode;
  picked: string[] | undefined; onPick: (keys: string[], more: boolean) => void; onOpen?: (p: Slot) => void; line?: number; faint?: (key: string) => boolean; labels?: number; height?: string; /** One at a time: no dragging across several. */ single?: boolean;
}) {
  const [drag, setDrag] = useState<{ a: number; b: number; more: boolean } | null>(null);
  const live = useRef(drag), big = useContext(Big);
  live.current = drag;
  useEffect(() => {
    const up = () => {
      const d = live.current;
      if (!d) return;
      setDrag(null);
      onPick(ps.slice(Math.min(d.a, d.b), Math.max(d.a, d.b) + 1).map(p => p.key), d.more);
    };
    // A finger that starts on a bar and then scrolls the page chooses nothing.
    const stop = () => setDrag(null);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", stop);
    return () => { window.removeEventListener("pointerup", up); window.removeEventListener("pointercancel", stop); };
  }, [ps, onPick]);
  const { low, high } = axis([...ps.map(p => value(p.key)), line ?? null]);
  const at = (x: number) => ((x - low) / (high - low)) * 100;
  // On a phone only as many names as fit beside each other; Arabic and Russian months are long.
  const fit = window.innerWidth < 768 ? Math.floor(290 / (Math.max(...ps.map(p => short(p).length)) * 6.2 + 8)) : Infinity;
  const every = Math.max(1, Math.ceil(ps.length / Math.max(1, Math.min(big ? 14 : labels, fit))));
  const lines = [...new Set([high / 1.04, 0, low / 1.04])].filter(x => x === 0 || Math.abs(at(x) - at(0)) > 9);
  return (
    // Time runs left to right in every chart, in Arabic too, as on trading platforms.
    <div dir="ltr" className="ps-12">
      <div className={cn("relative select-none touch-pan-y", big ? "h-[calc(100vh-15rem)]" : height)}>
        {lines.map(x => (
          <div key={x === 0 ? "zero" : x > 0 ? "top" : "bottom"} className="absolute inset-x-0 transition-[bottom] duration-300" style={{ bottom: `${at(x)}%` }}>
            <div className={cn("border-t", x === 0 ? "border-foreground/30" : "border-dashed border-border")} />
            <span className="absolute -start-12 w-11 -translate-y-1/2 text-end text-[10px] text-muted-foreground"><bdi dir="ltr">{text(x)}</bdi></span>
          </div>
        ))}
        {line != null && <div aria-hidden className="pointer-events-none absolute inset-x-0 z-10 border-t border-dashed border-foreground/60 transition-[bottom] duration-300" style={{ bottom: `${at(line)}%` }} />}
        <div className="absolute inset-0 flex">
          {ps.map((p, i) => {
            const v = value(p.key), n = v ?? 0;
            const on = drag ? i >= Math.min(drag.a, drag.b) && i <= Math.max(drag.a, drag.b) : picked?.includes(p.key);
            const dim = (drag || picked?.length) && !on;
            return (
              <button key={p.key} type="button" data-slot={p.key} aria-pressed={!!on} aria-label={`${name(p)}: ${v == null ? "–" : text(n)}`}
                onPointerDown={e => { if (e.button === 0) { e.currentTarget.releasePointerCapture?.(e.pointerId); setDrag({ a: i, b: i, more: adds(e) }); } }}
                onPointerEnter={() => { if (live.current && !single) setDrag({ ...live.current, b: i }); }}
                onClick={e => { if (e.detail === 0) onPick([p.key], adds(e)); }} onDoubleClick={onOpen && (() => onOpen(p))}
                {...hover(() => body(p))}
                className={cn("relative h-full min-w-0 flex-1 cursor-pointer transition-[background-color,opacity] duration-200 hover:bg-muted", on && "bg-primary/10", dim && "opacity-35")}>
                <span className={cn("absolute inset-x-[12%] mx-auto max-w-16 rounded-sm transition-[bottom,height,background-color] duration-300 ease-out motion-reduce:transition-none", faint?.(p.key) && "opacity-45")}
                  style={{ bottom: `${at(Math.min(0, n))}%`, height: `${n === 0 ? 0 : Math.max(0.8, at(Math.max(0, n)) - at(Math.min(0, n)))}%`, background: colour(n, p.key) }} />
              </button>
            );
          })}
        </div>
      </div>
      <div className="mt-1 flex text-[10px] text-muted-foreground" aria-hidden>
        {ps.map((p, i) => <span key={p.key} className={cn("min-w-0 flex-1 whitespace-nowrap", ps.length <= labels && "text-center")}>{i % every === 0 && (every === 1 || ps.length - i > every / 2) ? short(p) : ""}</span>)}
      </div>
    </div>
  );
}

/** For the scale beside a chart. */
export const tickText = (m: Shown, v: number) => (m === "trades" ? whole(v) : m === "winRate" ? pct(v) : scaleAmt(v));
/** The same for the five figures of some trades. */
export function TimeBars({ ps, by, m, step, picked, onPick, onOpen, inside }: {
  ps: Slot[]; by: Map<string, Sums>; m: Shown; step: ChartStep; picked: string[] | undefined; onPick: (keys: string[], more: boolean) => void; onOpen?: (p: Slot) => void; inside?: (key: string) => ReactNode;
}) {
  const all = [...by.values()].reduce((a, s) => a + s.trades, 0);
  const hint = !onOpen ? say("Click to filter, or drag across several.") : step === "day" ? say("Click to filter, or drag across several. Double-click to open the day.") : say("Click to filter, or drag across several. Double-click to zoom in.");
  return <Columns ps={ps} value={k => valueOf(by.get(k), m)} colour={v => colourOf(m, v)} text={v => tickText(m, v)} name={p => slotName(step, p)} short={p => tick(step, p.key)} picked={picked} onPick={onPick} onOpen={onOpen}
    body={p => <SumsTip name={slotName(step, p)} s={by.get(p.key)} all={all} hint={hint}>{inside?.(p.key)}</SumsTip>} />;
}

function Tile({ label, v, m, all, on, onClick, tip }: { label: string; v: number | null; m: Shown | "habit"; all: number | null; on?: boolean; onClick: () => void; tip: () => ReactNode }) {
  const run = useRunning(v), kind: Shown = m === "habit" ? "net" : m;
  return (
    <button type="button" onClick={onClick} aria-pressed={on} {...hover(tip)}
      className={cn("rounded-xl border bg-card px-3 py-2.5 text-start transition-colors duration-200 enabled:hover:border-primary/60", on ? "border-primary ring-1 ring-primary/40" : "border-border")}>
      <span className="block text-xs text-muted-foreground">{label}</span>
      <Figure m={kind} v={run} className="block text-xl font-bold leading-7" />
      <span className="block h-4 text-[11px] text-muted-foreground max-md:empty:hidden">{all != null && <>{say("of all:")} <Figure m={kind} v={all} /></>}</span>
    </button>
  );
}

type SortBy = "at" | "coin" | "amount" | "side" | "market" | "habit" | "held" | "fees" | "net";
/** What it was worth when it opened. */
export const worth = (t: SourceTrade) => (t.size ?? 0) * (t.entry ?? 0);
export const heldMs = (t: ExploreTrade) => (t.closedAt ? Date.parse(t.closedAt) - Date.parse(t.at) : 0);

export default function Interactive({ range, onDates }: { range: DateRange; onDates: (r: DateRange) => void }) {
  const tx = useBoardText();
  const names = useDimNames(), [, go] = useLocation();
  const { view, change, undo, canUndo } = useHistory<View>("tb_interactive", START, read);
  const { picks, shown } = view;
  const [sort, setSort] = useState<Sort<SortBy>>({ key: "at", down: true });
  const [more, setMore] = useState(() => (isPhone() ? 10 : 20));

  const { trades: loaded, from: asked, isError, refetch } = useTrades(range.from, range.to);

  // Other dates above start a new look: days zoomed into may not be part of them.
  const dates = `${range.from}:${range.to}`, before = useRef(dates);
  useEffect(() => {
    if (before.current === dates) return;
    before.current = dates;
    change(v => ({ zoom: [], picks: { ...v.picks, time: undefined }, step: null }));
  }, [dates, change]);

  const first = useMemo(() => (loaded ?? []).reduce((a, t) => (t.day < a ? t.day : a), range.to), [loaded, range.to]);
  const zoomed = view.zoom[view.zoom.length - 1];
  const from = zoomed?.from ?? (range.preset !== "custom" && first > asked ? first : asked), to = zoomed?.to ?? range.to;
  const step = view.step ? stepFor(from, to, view.step) : naturalStep(from, to);
  const keys = useMemo(() => keysFor(step), [step]);
  const inDates = useMemo(() => (loaded ?? []).filter(t => t.day >= from && t.day <= to), [loaded, from, to]);
  const { chosen, seen } = useMemo(() => crossFilter(inDates, picks, keys), [inDates, picks, keys]);
  const by = useMemo(() => Object.fromEntries(DIMS.map(d => [d, sumsBy(seen[d], keys[d])])) as Record<Dim, Map<string, Sums>>, [seen, keys]);
  const total = useMemo(() => sums(chosen), [chosen]), all = useMemo(() => sums(loaded ?? []), [loaded]);
  const ps = useMemo(() => slots(from, to, step), [from, to, step]);
  /** Every choice there is in these dates, so a part never loses its names. */
  const choices = useMemo(() => Object.fromEntries(DIMS.map(d => [d, [...new Set(inDates.map(keys[d]))]])) as Record<Dim, string[]>, [inDates, keys]);
  const listed = useMemo(() => {
    const of: Record<SortBy, (t: SourceTrade) => SortValue> = {
      at: t => Date.parse(t.at), coin: t => t.coin, amount: worth, side: t => names("side", t.side), market: t => names("market", t.market.toLowerCase()), habit: t => t.habit && names("habit", t.habit),
      held: t => (t.closedAt ? heldMs(t) : null), fees: t => t.fees, net: t => t.net,
    };
    return sorted<SourceTrade>(chosen, of[sort.key], sort.down);
  }, [chosen, sort]); // eslint-disable-line react-hooks/exhaustive-deps
  const pickTime = useCallback((list: string[], add: boolean) => change(v => ({ picks: pick(v.picks, "time", list, add) })), [change]);

  if (isError) return <div className="space-y-3 rounded-xl border border-border p-6 text-sm"><p>{say("Your trades could not be loaded.")}</p><Button size="sm" variant="outline" onClick={() => void refetch()}>{tx("retry")}</Button></div>;
  if (!loaded) return <Skeleton className="h-[36rem] rounded-xl" />;
  if (!loaded.length) return <LatestTrades dates={range} onGo={d => onDates(around(range, d))}><p className="rounded-xl border border-border bg-card p-6 text-sm">{say("No finished trades in these dates. Choose a longer time above.")}</p></LatestTrades>;

  const nameOf = (d: Dim, k: string): string => {
    if (d !== "time") return names(d, k);
    const p = ps.find(x => x.key === k);
    return p ? slotName(step, p) : k;
  };
  const click = (d: Dim) => (k: string, add: boolean) => change(v => ({ picks: pick(v.picks, d, [k], add) }));
  const clear = (d: Dim) => () => change(v => ({ picks: { ...v.picks, [d]: undefined } }));
  const inside = (d: Dim) => (k: string) => <>{d === "habit" && <EveryTrade habit={k} trades={seen.habit} />}<Inside trades={seen[d].filter(t => keys[d](t) === k)} skip={[d]} /></>;
  const items = (d: Dim, order?: readonly string[]): Item[] => (order ?? choices[d]).map(k => ({ key: k, name: nameOf(d, k), icon: d === "coin" ? <CoinLogo symbol={k} size={16} /> : undefined }));
  const active = DIMS.filter(d => picks[d]?.length);
  /** What the customer marked themself, shown once there is something. */
  const marked = (["mood", "plan"] as const).filter(d => choices[d].some(Boolean) || picks[d]?.length);
  const list = (d: Dim, extra?: { order?: readonly string[]; rows?: number; wide?: boolean; className?: string }) => (
    <Panel title={say(DIM_TITLES[d])} active={!!picks[d]?.length} onClear={clear(d)} className={extra?.className} folds={d !== "coin" && d !== "habit"}>
      <Bars items={items(d, extra?.order)} by={by[d]} m={shown} picked={picks[d]} onPick={click(d)} fixed={!!extra?.order} wide={extra?.wide} rows={extra?.rows} inside={inside(d)} />
      {d === "habit" && <HabitsOnce trades={seen.habit} />}
    </Panel>
  );
  const deeper = (p: { from: string; to: string }) => (step === "day" ? go(`/day/${p.from}`) : change(v => ({ zoom: [...v.zoom, { from: p.from, to: p.to }], step: null, picks: { ...v.picks, time: undefined } })));
  const zoomIn = () => {
    const mine = ps.filter(p => picks.time?.includes(p.key));
    if (mine.length) change(v => ({ zoom: [...v.zoom, { from: mine[0].from, to: mine[mine.length - 1].to }], step: null, picks: { ...v.picks, time: undefined } }));
  };
  const small = "inline-flex items-center gap-1 rounded-full border border-border bg-card px-2.5 py-0.5 text-xs font-medium transition-colors enabled:hover:border-primary/50 enabled:hover:text-primary disabled:opacity-40";
  const partial = active.length > 0 || view.zoom.length > 0;
  const head = (label: string, key: SortBy, end = true) => (
    <th className={cn("px-2 py-1.5 font-medium", end ? "text-end" : "text-start")} aria-sort={ariaSort(sort, key)}>
      <SortButton id={key} label={label} sort={sort} onSort={setSort} names={!end && key !== "at"} />
    </th>
  );
  const cell = (t: ExploreTrade, d: Dim, body: ReactNode) => (
    <button type="button" onClick={e => click(d)(keys[d](t), adds(e))} className="max-w-full rounded px-1 text-start leading-tight hover:bg-primary/10 hover:text-primary">{body}</button>
  );

  return (
    <div className="space-y-3">
      <PickBar picks={picks} nameOf={nameOf} onRemove={(d, k) => (k == null ? clear(d)() : click(d)(k, true))} undo={undo} canUndo={canUndo} reset={() => change(() => ({ picks: {}, zoom: [], step: null }))} canReset={partial} />

      <div className="grid grid-cols-2 gap-2 md:grid-cols-3 xl:grid-cols-6">
        {SHOWN.map(m => <Tile key={m} label={say(NAMES[m])} m={m} v={valueOf(total, m)} all={partial ? valueOf(all, m) : null} on={shown === m} onClick={() => change(() => ({ shown: m }))}
          tip={() => <HowTip name={say(NAMES[m])} m={m} trades={chosen as SourceTrade[]} hint={shown === m ? undefined : say("Show this in every chart")} />} />)}
        <Tile label={say("Result of habit trades")} m="habit" v={total.habitTrades ? total.habitNet : null} all={partial ? all.habitNet : null}
          onClick={() => openSource({ name: say("Result of habit trades"), measure: "habits", from, to, where: active.length ? { ids: chosen.map(t => t.id) } : undefined })}
          tip={() => <HowTip name={say("Result of habit trades")} m="habits" trades={chosen as SourceTrade[]} hint={say("Click to look closer")} />} />
      </div>

      <div className="grid gap-3 lg:grid-cols-2 xl:grid-cols-3">
        <Panel title={`${say(NAMES[shown])} · ${say(DIM_TITLES.time)}`} active={!!picks.time?.length} onClear={clear("time")} className="lg:col-span-2"
          right={<>
            {!!picks.time?.length && step !== "day" && <button type="button" onClick={zoomIn} className={cn(small, "border-primary text-primary")}><ZoomIn className="h-3.5 w-3.5" />{say("Zoom in")}</button>}
            {view.zoom.length > 0 && <button type="button" onClick={() => change(v => ({ zoom: v.zoom.slice(0, -1), step: null, picks: { ...v.picks, time: undefined } }))} className={small}><ZoomOut className="h-3.5 w-3.5" />{say("Zoom out")}</button>}
            <span className="seg" role="group" aria-label={say("Show by")}>
              {CHART_STEPS.map(s => (
                <button key={s} type="button" disabled={!fits(from, to, s)} aria-pressed={step === s} title={fits(from, to, s) ? undefined : say("Too many points for this time. Choose a shorter time.")}
                  onClick={() => change(v => ({ step: s, picks: { ...v.picks, time: undefined } }))}
                  className={cn("rounded px-2 py-0.5 text-xs disabled:cursor-not-allowed disabled:opacity-40", step === s ? "bg-primary text-primary-foreground" : "text-muted-foreground enabled:hover:bg-muted")}>{say(STEPS[s])}</button>
              ))}
            </span>
          </>}>
          <TimeBars ps={ps} by={by.time} m={shown} step={step} picked={picks.time} onPick={pickTime} onOpen={deeper} inside={inside("time")} />
        </Panel>
        {list("coin")}
        {list("habit", { className: "lg:row-span-2", rows: 9, wide: true })}
        {list("held", { order: choices.held.includes("") ? [...HELD, ""] : HELD })}
        {list("side", { order: ["long", "short"] })}
        {list("market")}
        {list("exchange")}
      </div>
      {marked.length > 0 && <div className={cn("grid gap-3", marked.length > 1 && "lg:grid-cols-2")}>{marked.map(d => <Fragment key={d}>{list(d)}</Fragment>)}</div>}

      <section className="rounded-xl border border-border bg-card p-3" aria-label={say("Trades")}>
        <h3 className="mb-1 text-sm font-semibold">{say("The {n} trades behind this", { n: whole(chosen.length) })}</h3>
        <div className="overflow-x-auto">
          <table ref={cards} className="cards w-full table-fixed text-sm">
            <colgroup><col className="w-[14%]" /></colgroup>
            <thead className="text-xs text-muted-foreground"><tr>
              {head(say("Opened"), "at", false)}{head(say("Coin"), "coin", false)}<th className="w-[18%] px-2 py-1.5 text-start font-medium" aria-sort={ariaSort(sort, "amount", "side")}><SortButton id="amount" label={say("Amount")} sort={sort} onSort={setSort} /> <span aria-hidden>·</span> <SortButton id="side" label={say("Side")} sort={sort} onSort={setSort} names /></th>
              {head(say("Market"), "market", false)}{head(say("Habit"), "habit", false)}{head(say("Time held"), "held")}{head(say("Fees"), "fees")}{head(say("Net P&L"), "net")}
              <th className="w-9"><span className="sr-only">{say("Open")}</span></th>
            </tr></thead>
            <tbody>
              {listed.slice(0, more).map(t => (
                <tr key={t.id} {...hover(() => <TradeTip t={t} hint={say("Click a coin, side, market or habit to show only those.")} />)} className="border-t border-border/60 hover:bg-muted/50">
                  <td className="truncate px-2 py-1">{when(t.at, { day: "numeric", month: "short", year: "numeric" })}</td>
                  <td className="card-lead px-1 py-1">{cell(t, "coin", <><CoinLogo symbol={t.coin} size={16} className="me-1.5" /><bdi>{t.coin}</bdi></>)}</td>
                  <td className="whitespace-nowrap px-2 py-1"><bdi dir="ltr" className="font-semibold tabular-nums">{amt(worth(t))}</bdi> <span className="text-xs text-muted-foreground">{cell(t, "side", nameOf("side", t.side))}</span></td>
                  <td className="px-1 py-1">{cell(t, "market", nameOf("market", t.market.toLowerCase()))}</td>
                  <td className="px-1 py-1 text-muted-foreground">{t.habit && t.habit !== "liquidated" ? cell(t, "habit", nameOf("habit", t.habit)) : <span className="px-1">{namedHabit(t) ? nameOf("habit", namedHabit(t)!) : "–"}</span>}</td>
                  <td className="px-2 py-1 text-end">{t.closedAt ? spanText(heldMs(t) / 60_000) : "–"}</td>
                  <td className="whitespace-nowrap px-2 py-1 text-end">{t.liquidated && <Liquidated className="me-1" />}<Fees fees={t.fees} parts={t.feeParts} funding={t.funding}><Money v={-t.fees} /></Fees></td>
                  <td className="card-net px-2 py-1 text-end font-semibold"><Money v={t.net} /></td>
                  <td className="card-link py-1 text-center"><Link href={`/trade/${t.id}`} aria-label={say("Open this trade")} className="inline-block rounded p-1 text-primary hover:bg-primary/10"><ArrowUpRight className="h-4 w-4 rtl:-scale-x-100" /></Link></td>
                  <TradeSub side={nameOf("side", t.side)} at={t.at} />
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {listed.length > more && <button type="button" onClick={() => setMore(more + 50)} className="mt-2 text-sm font-medium text-primary hover:underline">{say("Show more")}</button>}
        {!listed.length && <p className="py-3 text-sm text-muted-foreground">{say("No trades match all of these choices.")}</p>}
      </section>
    </div>
  );
}
