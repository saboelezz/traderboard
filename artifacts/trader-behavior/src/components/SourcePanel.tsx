import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Link, useLocation } from "wouter";
import { ArrowUpRight, MousePointerClick, RotateCcw, SlidersHorizontal, X } from "lucide-react";
import { CoinLogo } from "@/components/CoinLogo";
import { hideTip, hover } from "@/components/FollowTip";
import { Inside, TipBox } from "@/components/Tips";
import { Ltr, Money, pct } from "@/components/MoneyBoard";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { slots } from "@/lib/chart-build";
import { slotName } from "@/lib/chart-names";
import { exchangeName, gapList, gapsOf, useCoverage } from "@/lib/coverage";
import { currencyWord, displayCurrency } from "@/lib/currency";
import { daysText } from "@/lib/dates";
import { DIM_TITLES, useDimNames } from "@/lib/dim-names";
import { DIMS, HELD, crossFilter, keysFor, naturalStep, pick, type Dim, type Picks } from "@/lib/explore";
import { useReviewText, type ReviewKey } from "@/lib/review-text";
import { say, when } from "@/lib/say";
import { MEASURES, behind, hasShares, isFeePart, origins, partOf, tradesLink, type SourceSpec, type SourceTrade, type Unit } from "@/lib/source";
import { openSource, useSourcePref } from "@/lib/source-view";
import { useTrades } from "@/lib/use-trades";
import { cn } from "@/lib/utils";

/**
 * Opens beside the page when a number is clicked: how it is worked out, what it is made of, where the trades came
 * from, and the trades themselves. Every bar in it can be clicked, and the rest of it follows, like on the dashboard's
 * Interactive tab. Everything is worked out here from one list of trades (lib/source.ts).
 */
const whole = (n: number) => Math.round(n).toLocaleString("en-US");
const Figure = ({ u, v, className }: { u: Unit; v: number | null; className?: string }) =>
  v == null ? <span className={className}>–</span> : u === "money" ? <Money v={v} className={className} />
    : <Ltr className={className}>{u === "pct" ? pct(v) : u === "ratio" ? v.toFixed(2) : whole(v)}</Ltr>;
const small = "inline-flex items-center gap-1 rounded-full border border-border bg-card px-2.5 py-0.5 text-xs font-medium transition-colors enabled:hover:border-primary/50 enabled:hover:text-primary disabled:opacity-40";
const SPLITS = DIMS.filter((d): d is Exclude<Dim, "time"> => d !== "time");
type Split = (typeof SPLITS)[number];

const Part = ({ title, right, children }: { title: string; right?: ReactNode; children: ReactNode }) => (
  <section aria-label={title} className="space-y-2 border-t border-border pt-3">
    <div className="flex min-h-6 items-center gap-2"><h3 className="text-sm font-semibold">{title}</h3><div className="ms-auto">{right}</div></div>
    {children}
  </section>
);

export default function SourcePanel({ spec }: { spec: SourceSpec }) {
  const [at] = useLocation(), first = useRef(at), box = useRef<HTMLElement>(null);
  // It belongs to the page it was opened on.
  useEffect(() => { if (first.current !== at) { first.current = at; openSource(null); } }, [at]);
  useEffect(() => {
    const back = document.activeElement as HTMLElement | null;
    box.current?.focus({ preventScroll: true });
    const key = (e: KeyboardEvent) => { if (e.key === "Escape" && !e.defaultPrevented) openSource(null); };
    window.addEventListener("keydown", key);
    return () => { window.removeEventListener("keydown", key); hideTip(); if (back?.isConnected) back.focus({ preventScroll: true }); };
  }, []);
  return (
    <aside ref={box} tabIndex={-1} role="dialog" aria-label={say("Where this number comes from")}
      className="fixed inset-y-0 end-0 z-50 flex w-[27rem] max-w-full flex-col border-s border-border bg-card shadow-2xl outline-none animate-in fade-in-0 slide-in-from-right-8 duration-200 motion-reduce:animate-none">
      <Body key={JSON.stringify(spec)} spec={spec} />
    </aside>
  );
}

function Body({ spec }: { spec: SourceSpec }) {
  const m = MEASURES[spec.measure], pref = useSourcePref(), names = useDimNames(), rv = useReviewText();
  const [, go] = useLocation();
  const [picks, setPicks] = useState<Picks>({});
  const [chosenSplit, setSplit] = useState<Split | null>(null);
  const [allRows, setAllRows] = useState(false);
  const [newest, setNewest] = useState(false), [more, setMore] = useState(8);

  const { trades, from, isError, refetch } = useTrades(spec.from, spec.to);
  const all = useMemo(() => (trades ? behind({ ...spec, from }, trades) : null), [trades, spec, from]);
  const [a, b] = useMemo(() => (all ?? []).reduce(([x, y], t) => [t.day < x ? t.day : x, t.day > y ? t.day : y], [spec.to, from]), [all, spec.to, from]);
  const step = a <= b ? naturalStep(a, b) : "day";
  const keys = useMemo(() => keysFor(step), [step]);
  const { chosen, seen } = useMemo(() => crossFilter(all ?? [], picks, keys), [all, picks, keys]);

  const w = spec.where ?? {};
  const narrowed = [
    spec.about, w.symbol ?? w.coin ?? w.q?.toUpperCase(), w.exchange && exchangeName(w.exchange.toLowerCase()), w.market && names("market", w.market.toLowerCase()), w.side && names("side", w.side),
    w.habit === "any" ? say("Trades with a habit") : w.habit === "none" ? say("Trades with no habit") : w.habit && rv(w.habit as ReviewKey), w.pattern && rv(w.pattern as ReviewKey),
    w.held && names("held", w.held), w.weekday != null && when(new Date(Date.UTC(2023, 0, 1 + w.weekday, 12)), { weekday: "long", timeZone: "UTC" }), w.mood && names("mood", w.mood),
  ].filter(Boolean) as string[];
  const active = DIMS.filter(d => picks[d]?.length), partial = active.length > 0;
  const click = (d: Dim, k: string, add: boolean) => setPicks(p => pick(p, d, [k], add));

  const head = (
    <header className="relative space-y-1 border-b border-border bg-muted/50 px-4 pb-3 pt-3">
      <div className="flex items-start gap-2 pe-8">
        <div className="min-w-0">
          <p className="text-xs text-muted-foreground">{say("Where this number comes from")}</p>
          <h2 className="truncate text-base font-semibold">{spec.name}</h2>
        </div>
      </div>
      <button type="button" onClick={() => openSource(null)} aria-label={say("Close")} title={say("Close (Esc)")} className="absolute end-3 top-3 rounded-full p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"><X className="h-4 w-4" /></button>
      {all && <p data-value className="text-3xl font-bold leading-9"><Figure u={m.unit} v={m.of(chosen)} />{partial && <span className="ms-2 align-middle text-xs font-normal text-muted-foreground">{say("of all:")} <Figure u={m.unit} v={m.of(all)} /></span>}</p>}
      <p className="text-xs text-muted-foreground">{[daysText({ from, to: spec.to }), ...narrowed].join(" · ")}</p>
    </header>
  );
  if (isError) return <>{head}<div className="space-y-3 p-4 text-sm"><p>{say("Your trades could not be loaded.")}</p><Button size="sm" variant="outline" onClick={() => void refetch()}>{say("Try again")}</Button></div></>;
  if (!all) return <>{head}<div className="space-y-3 p-4"><Skeleton className="h-24 rounded-lg" /><Skeleton className="h-52 rounded-lg" /><Skeleton className="h-40 rounded-lg" /></div></>;
  if (!all.length) return <>{head}<p className="p-4 text-sm">{say("No finished trades are behind this number.")}</p></>;

  const splits = SPLITS.filter(d => picks[d]?.length || new Set(all.map(keys[d])).size > 1);
  const wanted = [chosenSplit, pref.by, m.by, "coin", "side"], split = wanted.find((d): d is Split => splits.includes(d as Split)) ?? splits[0];
  const sorted = [...chosen].sort(newest ? (x, y) => Date.parse(y.at) - Date.parse(x.at) : (x, y) => Math.abs(partOf(spec.measure, y)) - Math.abs(partOf(spec.measure, x)));
  const list = tradesLink({ ...spec, from }, picks);
  const explore = () => {
    // The dashboard's Interactive tab opens with the same trades chosen.
    const mine: Picks = { ...picks, time: undefined };
    if (w.symbol || w.q || w.coin) mine.coin ??= [...new Set(all.map(t => t.coin))];
    for (const d of ["exchange", "market", "side", "held", "mood"] as const) if (w[d]) mine[d] ??= [w[d]!.toLowerCase()];
    if (w.habit) mine.habit ??= w.habit === "none" ? [""] : w.habit === "any" ? [...new Set(all.map(t => t.habit ?? ""))] : [w.habit];
    const shown = spec.measure === "trades" || spec.measure === "winRate" || spec.measure === "avg" || spec.measure === "fees" ? spec.measure : isFeePart(spec.measure) ? "fees" : "net";
    try { sessionStorage.setItem("tb_interactive", JSON.stringify({ picks: JSON.parse(JSON.stringify(mine)), shown, step: null, zoom: [] })); } catch { /* it opens with everything */ }
    openSource(null);
    go(`/?tab=interactive&from=${from}&to=${spec.to}`);
  };

  return (
    <>
      {head}
      <div className="flex-1 space-y-3 overflow-y-auto px-4 pb-4 pt-3 text-sm">
        {partial && (
          <div className="flex flex-wrap items-center gap-1.5">
            {active.flatMap(d => picks[d]!.map(k => ({ d, k, text: d === "time" ? slotName(step, slots(a, b, step).find(p => p.key === k) ?? { from: k, to: k }) : names(d, k) }))).map(({ d, k, text }) => (
              <button key={`${d}:${k}`} type="button" onClick={() => click(d, k, true)} aria-label={say("Remove {name}", { name: text })}
                className="inline-flex items-center gap-1 rounded-full bg-primary px-2.5 py-1 text-xs font-medium text-primary-foreground">{text}<X className="h-3 w-3" /></button>
            ))}
            <button type="button" onClick={() => setPicks({})} className={cn(small, "ms-auto")}><RotateCcw className="h-3 w-3" />{say("Show all")}</button>
          </div>
        )}

        {pref.parts.how && (
          <section aria-label={say("How it is calculated")} className="space-y-1.5">
            <h3 className="text-sm font-semibold">{say("How it is calculated")}</h3>
            <dl className="rounded-lg bg-muted/60 px-3 py-1.5">
              {m.lines(chosen).map((l, i) => (
                <div key={i} className={cn("grid grid-cols-[1rem_minmax(0,1fr)_auto] gap-2 py-1", l.op === "=" && "mt-0.5 border-t border-border font-semibold")}>
                  <span aria-hidden className="text-center text-muted-foreground">{l.op}</span><dt className={cn(l.op !== "=" && "text-muted-foreground")}>{say(l.label)}</dt><dd className="font-medium"><Figure u={l.unit} v={l.v} /></dd>
                </div>
              ))}
            </dl>
          </section>
        )}

        {pref.parts.made && (split || a < b) && (
          <Part title={say("What it is made of")} right={<span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground"><MousePointerClick className="h-3 w-3" />{say("Click to look closer")}</span>}>
            {a < b && <Strip ps={slots(a, b, step)} trades={seen.time} of={m.of} u={m.unit} m={spec.measure} keyOf={keys.time} picked={picks.time} name={p => slotName(step, p)} onPick={(k, add) => click("time", k, add)} />}
            {split && <>
              <div className="flex flex-wrap gap-1" role="group" aria-label={say("Split by")}>
                {splits.map(d => (
                  <button key={d} type="button" aria-pressed={d === split} onClick={() => { setSplit(d); setAllRows(false); }}
                    className={cn("rounded-full px-2.5 py-0.5 text-xs font-medium", d === split ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground hover:text-foreground")}>{say(DIM_TITLES[d])}</button>
                ))}
              </div>
              <Rows spec={spec} dim={split} trades={seen[split]} keyOf={keys[split]} picked={picks[split]} name={k => names(split, k)} whole={allRows} onWhole={() => setAllRows(true)} onPick={(k, add) => click(split, k, add)} />
            </>}
          </Part>
        )}

        {pref.parts.from && <Part title={say("Where the trades came from")}><From trades={chosen} /></Part>}

        {pref.parts.trades && (
          <Part title={say(chosen.length === 1 ? "The trade behind it" : "The {n} trades behind it", { n: whole(chosen.length) })} right={chosen.length > 1 && (
            <span className="seg" role="group" aria-label={say("Order")}>
              {[false, true].map(n => <button key={String(n)} type="button" aria-pressed={newest === n} onClick={() => setNewest(n)} className={cn("px-2 py-0.5 text-xs", newest === n ? "text-primary-foreground" : "text-muted-foreground")}>{say(n ? "Newest" : "Biggest")}</button>)}
            </span>
          )}>
            <ul className="-mx-2">
              {sorted.slice(0, more).map(t => (
                <li key={t.id}>
                  <Link href={`/trade/${t.id}`} className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-3 rounded-md px-2 py-1.5 hover:bg-primary/10">
                    <span className="flex min-w-0 items-center gap-2"><CoinLogo symbol={t.symbol} size={18} /><bdi className="truncate font-medium">{t.symbol}</bdi><span className="shrink-0 text-xs text-muted-foreground">{names("side", t.side)}</span></span>
                    <span className="text-xs text-muted-foreground">{when(t.day + "T12:00:00", { day: "numeric", month: "short", year: "numeric" })}</span>
                    <span className="min-w-20 text-end font-semibold"><Money v={partOf(spec.measure, t)} /></span>
                  </Link>
                </li>
              ))}
            </ul>
            {sorted.length > more && <button type="button" onClick={() => setMore(more + 25)} className="text-xs font-medium text-primary hover:underline">{say("Show more")}</button>}
          </Part>
        )}
      </div>
      <footer className="flex flex-wrap items-center gap-2 border-t border-border bg-muted/50 px-4 py-2.5">
        {!w.ids && !w.leverage && w.hour == null && w.weekday == null && !w.pattern && <Button size="sm" onClick={explore} className="gap-1.5"><MousePointerClick className="h-4 w-4" />{say("Explore these")}</Button>}
        {list && <Button size="sm" variant="outline" asChild className="gap-1.5"><Link href={list}>{say("Open in Trades")}<ArrowUpRight className="h-4 w-4 rtl:-scale-x-100" /></Link></Button>}
        <Link href="/settings#numbers" title={say("Choose what this shows")} aria-label={say("Choose what this shows")} className="ms-auto rounded-full p-2 text-muted-foreground hover:bg-muted hover:text-foreground"><SlidersHorizontal className="h-4 w-4" /></Link>
      </footer>
    </>
  );
}

const colour = (u: Unit, spec: SourceSpec["measure"] | null, v: number) => (spec && (spec === "fees" || spec === "avgFee" || spec === "feeShare" || isFeePart(spec)) ? "var(--series-2)" : u === "money" ? (v >= 0 ? "var(--up-500)" : "var(--down-500)") : "var(--series-1)");
const grouped = (trades: SourceTrade[], keyOf: (t: SourceTrade) => string) => {
  const by = new Map<string, SourceTrade[]>();
  for (const t of trades) { const k = keyOf(t), list = by.get(k); if (list) list.push(t); else by.set(k, [t]); }
  return by;
};
const tip = (name: string, u: Unit, v: number | null, trades: SourceTrade[], on: boolean, dim: Dim, m: SourceSpec["measure"]) => hover(() => (
  <TipBox title={name} hint={on ? say("Click again to clear") : say("Click to filter. Hold Ctrl to add.")}
    lines={[{ name: say("Amount"), value: <Figure u={u} v={v} className="font-semibold" /> }, { name: say("Trades"), value: <Ltr>{whole(trades.length)}</Ltr> }]}><Inside trades={trades} m={m} skip={[dim]} /></TipBox>
));

/** Small standing bars over time. */
function Strip({ ps, trades, of, u, m, keyOf, picked, name, onPick }: {
  ps: { key: string; from: string; to: string }[]; trades: SourceTrade[]; of: (ts: SourceTrade[]) => number | null; u: Unit; m: SourceSpec["measure"]; keyOf: (t: SourceTrade) => string;
  picked: string[] | undefined; name: (p: { from: string; to: string }) => string; onPick: (key: string, add: boolean) => void;
}) {
  const by = useMemo(() => grouped(trades, keyOf), [trades, keyOf]);
  const vs = ps.map(p => { const ts = by.get(p.key); return ts ? of(ts) ?? 0 : 0; });
  const high = Math.max(0, ...vs), low = Math.min(0, ...vs), size = high - low || 1, y = (v: number) => ((v - low) / size) * 100;
  return (
    <div dir="ltr">
      <div className="relative flex h-16">
        <span aria-hidden className="absolute inset-x-0 border-t border-foreground/25" style={{ bottom: `${y(0)}%` }} />
        {ps.map((p, i) => {
          const v = vs[i], on = !!picked?.includes(p.key), n = by.get(p.key)?.length ?? 0;
          return (
            <button key={p.key} type="button" aria-pressed={on} aria-label={name(p)} disabled={!n} onClick={e => onPick(p.key, e.ctrlKey || e.metaKey || e.shiftKey)} {...(n ? tip(name(p), u, v, by.get(p.key)!, on, "time", m) : {})}
              className={cn("relative h-full min-w-0 flex-1 transition-[background-color,opacity] enabled:hover:bg-muted", !!picked?.length && !on && "opacity-35")}>
              <span className="absolute inset-x-[10%] rounded-[2px] transition-[bottom,height] duration-300 motion-reduce:transition-none"
                style={{ bottom: `${y(Math.min(0, v))}%`, height: `${v === 0 ? 0 : Math.max(2, (Math.abs(v) / size) * 100)}%`, background: colour(u, null, v) }} />
            </button>
          );
        })}
      </div>
      <p className="mt-0.5 flex justify-between text-[10px] text-muted-foreground"><span>{name({ from: ps[0].from, to: ps[0].to })}</span>{ps.length > 1 && <span>{name(ps[ps.length - 1])}</span>}</p>
    </div>
  );
}

const ROWS = 8;
function Rows({ spec, dim, trades, keyOf, picked, name, whole: every, onWhole, onPick }: {
  spec: SourceSpec; dim: Dim; trades: SourceTrade[]; keyOf: (t: SourceTrade) => string; picked: string[] | undefined; name: (k: string) => string;
  whole: boolean; onWhole: () => void; onPick: (key: string, add: boolean) => void;
}) {
  const m = MEASURES[spec.measure];
  const rows = useMemo(() => {
    const list = [...grouped(trades, keyOf)].map(([k, ts]) => ({ k, ts, n: ts.length, v: m.of(ts) }));
    if (dim === "held") return list.sort((x, y) => (HELD as readonly string[]).indexOf(x.k) - (HELD as readonly string[]).indexOf(y.k));
    // A short list runs from best to worst. A long one starts with what matters most.
    const rank = (r: (typeof list)[number]) => (r.v == null ? -Infinity : list.length <= ROWS && !hasShares(spec.measure) ? r.v : m.adds ? Math.abs(r.v) : r.n);
    return list.sort((x, y) => rank(y) - rank(x));
  }, [trades, keyOf, m, dim, spec.measure]);
  const total = m.of(trades), top = Math.max(...rows.map(r => Math.abs(r.v ?? 0))) || 1;
  const both = rows.some(r => (r.v ?? 0) < 0) && rows.some(r => (r.v ?? 0) > 0);
  return (
    <div>
      <ul>
        {rows.slice(0, every ? undefined : ROWS).map(r => {
          const on = !!picked?.includes(r.k), v = r.v ?? 0, len = (Math.abs(v) / top) * (both ? 50 : 100);
          return (
            <li key={r.k}>
              <button type="button" aria-pressed={on} onClick={e => onPick(r.k, e.ctrlKey || e.metaKey || e.shiftKey)} {...tip(name(r.k), m.unit, r.v, r.ts, on, dim, spec.measure)}
                className={cn("grid h-8 w-full grid-cols-[minmax(0,38%)_minmax(0,1fr)_auto] items-center gap-2 rounded-md px-1.5 text-start text-xs transition-[background-color,opacity] hover:bg-muted", on && "bg-primary/10 ring-1 ring-primary/40", !!picked?.length && !on && "opacity-40")}>
                <span className="flex min-w-0 items-center gap-1.5">{dim === "coin" && <CoinLogo symbol={r.k} size={16} />}<span className="truncate">{name(r.k)}</span></span>
                <span aria-hidden className="relative h-3">
                  {both && <span className="absolute inset-y-[-3px] start-1/2 w-px bg-border" />}
                  <span className="absolute inset-y-0 rounded-sm transition-[width] duration-300 motion-reduce:transition-none"
                    style={{ width: `${v === 0 ? 0 : Math.max(1, len)}%`, insetInlineStart: both ? `${v < 0 ? 50 - len : 50}%` : 0, background: colour(m.unit, spec.measure, v) }} />
                </span>
                <span className="min-w-20 text-end font-medium"><Figure u={m.unit} v={r.v} />{hasShares(spec.measure) && total ? <span className="ms-1.5 inline-block w-8 text-muted-foreground">{pct(v / total)}</span> : null}</span>
              </button>
            </li>
          );
        })}
      </ul>
      {!every && rows.length > ROWS && <button type="button" onClick={onWhole} className="mt-1 text-xs font-medium text-primary hover:underline">{say("Show all {n}", { n: rows.length })}</button>}
    </div>
  );
}

function From({ trades }: { trades: SourceTrade[] }) {
  const names = useDimNames(), { data } = useCoverage();
  return (
    <div className="space-y-2">
      <ul className="space-y-1.5">
        {origins(trades).map(o => {
          const gaps = o.exchange === "manual" ? [] : gapsOf(data, "trades").filter(i => i.exchange === o.exchange);
          return (
            <li key={o.exchange + o.market} className="rounded-lg border border-border px-3 py-2">
              <p className="flex justify-between gap-2"><span className="font-medium">{exchangeName(o.exchange)} · {names("market", o.market)}</span><span className="text-muted-foreground">{say(o.trades === 1 ? "1 trade" : "{n} trades", { n: whole(o.trades) })}</span></p>
              <p className="text-xs text-muted-foreground">{daysText({ from: o.first, to: o.last })}</p>
              {gaps.length > 0 && <p className="mt-1 text-xs text-amber-700 dark:text-amber-400">{say("Not all here:")} {gapList(gaps)}</p>}
            </li>
          );
        })}
      </ul>
      <p className="text-xs leading-relaxed text-muted-foreground">
        {say("Only finished trades are counted, on the day they were opened.")}{" "}
        {displayCurrency() !== "USD" && <>{say("Each one is turned into {currency} at the rate of the day it closed.", { currency: currencyWord() })}{" "}</>}
        <Link href="/health" className="text-primary hover:underline">{say("See what your data covers")}</Link>
      </p>
    </div>
  );
}
