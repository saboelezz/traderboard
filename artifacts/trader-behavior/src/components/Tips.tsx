import { useMemo, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Amount, OUT } from "@/components/Amount";
import { hover } from "@/components/FollowTip";
import { CoinLogo, coinOf } from "@/components/CoinLogo";
import { slotName } from "@/lib/chart-names";
import { slots } from "@/lib/chart-build";
import { daysText } from "@/lib/dates";
import { useDimNames } from "@/lib/dim-names";
import { SHOWN, keysFor, naturalStep, sums, sumsBy, valueOf, type Dim, type Shown, type Sums } from "@/lib/explore";
import { getJson } from "@/lib/get-json";
import type { ReportTrade } from "@/lib/report";
import { sizeText } from "@/lib/forex";
import { withMinus } from "@/lib/currency";
import { say, spanText, when, percent } from "@/lib/say";
import { MEASURES, behind, matches, topTrade, type MeasureKey, type SourceSpec, type SourceTrade, type Unit, type Where } from "@/lib/source";
import { tradeHere, useTrades } from "@/lib/use-trades";
import { cn } from "@/lib/utils";

/** What the hover box says (components/FollowTip.tsx): a few figures, what they are made of, and what a click does. */
const whole = (n: number) => Math.round(n).toLocaleString("en-US");
const Ltr = ({ children }: { children: ReactNode }) => <bdi dir="ltr" className="tabular-nums">{children}</bdi>;
export const Fig = ({ u, v }: { u: Unit; v: number | null }) =>
  v == null ? <>–</> : u === "money" ? <Amount v={v} /> : u === "pct" && v < 0 ? <span className={OUT}><Ltr>{withMinus(v, percent(Math.round(-v * 100)))}</Ltr></span> : <Ltr>{u === "pct" ? percent(Math.round(v * 100)) : u === "ratio" ? v.toFixed(2) : whole(v)}</Ltr>;

export interface TipLine { name: ReactNode; value: ReactNode; mark?: ReactNode; strong?: boolean }
export function TipBox({ title, sub, lines = [], hint, children }: { title: ReactNode; sub?: ReactNode; lines?: (TipLine | false | null | undefined)[]; hint?: string; children?: ReactNode }) {
  const rows = lines.filter((l): l is TipLine => !!l);
  return (
    <div className="space-y-1.5">
      <div><p className="font-semibold">{title}</p>{sub && <p className="text-muted-foreground">{sub}</p>}</div>
      {rows.length > 0 && (
        <dl>{rows.map((l, i) => (
          <div key={i} className={cn("flex items-center gap-2 py-px", l.strong && "mt-0.5 border-t border-border pt-1 font-semibold")}>
            {l.mark}<dt className={cn(!l.strong && "text-muted-foreground")}>{l.name}</dt><dd className="ms-auto ps-5 text-end font-medium">{l.value}</dd>
          </div>
        ))}</dl>
      )}
      {children}
      {hint && <p className="border-t border-border pt-1 text-muted-foreground">{hint}</p>}
    </div>
  );
}

/** A number or a few words that say more on hover, where a click has nowhere to go. */
export const Tipped = ({ tip, className, children }: { tip: () => ReactNode; className?: string; children: ReactNode }) => <span {...hover(tip)} className={cn("tipped", className)}>{children}</span>;

/** A name, how to write it, and the two numbers. `apart`: two separate groups, whose difference in this says nothing. */
export type Versus = [name: ReactNode, u: Unit, a: number | null, b: number | null, apart?: boolean];
/** The five figures of two sets of trades, for a VersusTip. */
export const sumRows = (a: Sums, b: Sums): Versus[] => SHOWN.map(m => [say(NAMES[m]), UNITS[m], a.trades ? valueOf(a, m) : null, b.trades ? valueOf(b, m) : null]);
/** How far something went up or down that is neither good nor bad by itself: an arrow instead of a plus or minus. */
export const Went = ({ d, children }: { d: number; children: ReactNode }) => <span className="whitespace-nowrap">{d !== 0 && <span className="text-muted-foreground">{d > 0 ? "↑" : "↓"} </span>}<bdi>{children}</bdi></span>;
export function Moved({ u, a, b }: { u: Unit; a: number | null; b: number | null }) {
  if (a == null || b == null) return <>–</>;
  if (u === "money") return <Amount v={b - a} />;
  const d = u === "pct" ? Math.round(b * 100) - Math.round(a * 100) : b - a, text = u === "ratio" ? Math.abs(d).toFixed(2) : whole(Math.abs(d));
  return <Went d={d}>{u === "pct" ? say("{n} points", { n: text }) : text}</Went>;
}
/** The same figures of two periods, or of two groups of trades, side by side with the difference. */
export function VersusTip({ title, sub, names, rows, change, hint, children }: { title: ReactNode; sub?: ReactNode; names: [ReactNode, ReactNode]; rows: (Versus | false)[]; change?: string; hint?: string; children?: ReactNode }) {
  const cell = "py-px ps-4 text-end";
  return (
    <TipBox title={title} sub={sub} hint={hint}>
      <table className="w-full">
        <thead><tr className="text-muted-foreground"><th />{[...names, change ?? say("Change")].map((n, i) => <th key={i} className={cn(cell, "align-bottom font-normal")}>{n}</th>)}</tr></thead>
        <tbody>{rows.filter((r): r is Versus => !!r).map(([name, u, a, b, apart], i) => (
          <tr key={i} className="font-medium"><td className="py-px font-normal text-muted-foreground">{name}</td><td className={cell}><Fig u={u} v={a} /></td><td className={cell}><Fig u={u} v={b} /></td><td className={cell}>{!apart && <Moved u={u} a={a} b={b} />}</td></tr>
        ))}</tbody>
      </table>
      {children}
    </TipBox>
  );
}

const NAMES: Record<Shown, string> = { net: "Net P&L", trades: "Trades", winRate: "Win rate", avg: "Average trade", fees: "Fees" };
const UNITS: Record<Shown, Unit> = { net: "money", trades: "count", winRate: "pct", avg: "money", fees: "money" };
export const sumLines = (s: Sums): TipLine[] => SHOWN.map(m => ({ name: say(NAMES[m]), value: <Fig u={UNITS[m]} v={valueOf(s, m)} /> }));

/** The five figures of some trades. `all` is how many trades there are beside these. */
export const SumsTip = ({ name, s, all, hint, children }: { name: ReactNode; s: Sums | undefined; all?: number; hint?: string; children?: ReactNode }) => (
  <TipBox title={name} hint={hint} sub={!s?.trades && say("No trades")}
    lines={s?.trades ? [...sumLines(s), !!all && all > s.trades && { name: say("Share of all trades"), value: <Ltr>{percent(Math.max(1, Math.round((s.trades / all) * 100)))}</Ltr> }] : []}>{children}</TipBox>
);

const MOST = 4;
export interface BarRow { key: string; name: ReactNode; coin?: string; v: number }
/** Small bars, one for each part, in the order they come. `paint` for amounts that are neither made nor lost, `show` to write them another way. */
export function BarRows({ rows, u = "money", paint, show, most = MOST }: { rows: BarRow[]; u?: Unit; paint?: string; show?: (v: number) => ReactNode; most?: number }) {
  if (!rows.length) return null;
  const top = Math.max(...rows.slice(0, most).map(r => Math.abs(r.v))) || 1;
  return (
    <div className="space-y-0.5 border-t border-border pt-1.5">
      {rows.slice(0, most).map(r => (
        <div key={r.key} className="grid grid-cols-[minmax(0,7.5rem)_3.5rem_minmax(3.5rem,auto)] items-center gap-2">
          <span className="flex min-w-0 items-center gap-1.5">{r.coin && <CoinLogo symbol={r.coin} size={13} />}<span className="truncate">{r.name}</span></span>
          <span aria-hidden className="h-2 rounded-sm bg-muted"><span className="block h-full rounded-sm" style={{ width: `${Math.max(3, (Math.abs(r.v) / top) * 100)}%`, background: paint ?? (u === "money" ? (r.v >= 0 ? "var(--up-500)" : "var(--down-500)") : "var(--series-1)") }} /></span>
          <span className="text-end font-medium">{show ? show(r.v) : <Fig u={u} v={r.v} />}</span>
        </div>
      ))}
      {rows.length > most && <p className="text-muted-foreground">{say("and {n} more", { n: rows.length - most })}</p>}
    </div>
  );
}

/** Small bars of what a number is made of: coins, else days, else habits. */
export function Inside({ trades, m = "net", skip = [] }: { trades: SourceTrade[]; m?: MeasureKey; skip?: Dim[] }) {
  const names = useDimNames();
  const made = useMemo(() => {
    if (trades.length < 2) return null;
    const days = trades.map(t => t.day).sort(), from = days[0], to = days[days.length - 1], step = naturalStep(from, to), keys = keysFor(step);
    const dim = (["coin", "time", "habit", "side"] as const).find(d => !skip.includes(d) && new Set(trades.map(keys[d])).size > 1);
    if (!dim) return null;
    const by = new Map<string, SourceTrade[]>();
    for (const t of trades) { const k = keys[dim](t), l = by.get(k); if (l) l.push(t); else by.set(k, [t]); }
    const rows = [...by].map(([key, ts]) => ({ key, v: MEASURES[m].of(ts), n: ts.length })).filter(r => r.v != null) as { key: string; v: number; n: number }[];
    // A rate of one trade says little, so what was traded most comes first.
    rows.sort((a, b) => (MEASURES[m].adds ? Math.abs(b.v) - Math.abs(a.v) : b.n - a.n));
    const slot = dim === "time" ? new Map(slots(from, to, step).map(p => [p.key, slotName(step, p)])) : null;
    return { dim, rows, slot };
  }, [trades, m, skip.join()]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!made) return null;
  return <BarRows u={MEASURES[m].unit} paint={m === "fees" || m === "feeShare" || m === "avgFee" ? "var(--series-2)" : undefined}
    rows={made.rows.map(r => ({ key: r.key, v: r.v, coin: made.dim === "coin" ? r.key : undefined, name: made.slot?.get(r.key) ?? names(made.dim as Exclude<Dim, "time">, r.key) }))} />;
}

const Waiting = () => <div aria-hidden className="w-44 space-y-1.5 py-0.5">{[100, 80, 90].map(w => <div key={w} className="h-2.5 animate-pulse rounded bg-muted" style={{ width: `${w}%` }} />)}</div>;

/** How a number is worked out from trades that are here already. */
export const HowTip = ({ name, about, m, trades, before, hint }: { name: string; about?: string; m: MeasureKey; trades: SourceTrade[]; before?: number | null; hint?: string }) => {
  const mine = MEASURES[m].only?.(trades) ?? trades, u = MEASURES[m].unit;
  return (
    <TipBox title={name} sub={about} hint={hint}
      lines={[...MEASURES[m].lines(mine).map(l => ({ name: say(l.label), value: <Fig u={l.unit} v={l.v} />, strong: l.op === "=" })), before != null && { name: say("Before"), value: <Fig u={u} v={before} /> }]}>
      <Inside trades={mine} m={m} />
    </TipBox>
  );
};

/** The same for a number that only knows which trades it counts (components/Sourced.tsx). */
export function SourceTip({ spec }: { spec: SourceSpec }) {
  const { trades, from, isError } = useTrades(spec.from, spec.to);
  const mine = useMemo(() => (trades ? behind({ ...spec, from }, trades) : null), [trades]); // eslint-disable-line react-hooks/exhaustive-deps
  const about = [spec.about, daysText({ from: spec.from, to: spec.to })].filter(Boolean).join(" · "), hint = say("Click to look closer");
  if (isError) return <TipBox title={spec.name} sub={about} hint={hint} />;
  if (!mine) return <TipBox title={spec.name} sub={about}><Waiting /></TipBox>;
  return <HowTip name={spec.name} about={about} m={spec.measure} trades={mine} hint={hint} />;
}

/** The same trades split one way: how many, how often they won and what they gave. */
export function SplitTip({ spec, by }: { spec: SourceSpec; by: Exclude<Dim, "time"> }) {
  const names = useDimNames(), { trades, from, isError } = useTrades(spec.from, spec.to);
  const rows = useMemo(() => (trades ? [...sumsBy(behind({ ...spec, from }, trades), keysFor("month")[by])].sort((a, b) => b[1].trades - a[1].trades) : null), [trades]); // eslint-disable-line react-hooks/exhaustive-deps
  const cell = "py-px ps-4 text-end";
  return (
    <TipBox title={spec.name} sub={[spec.about, daysText({ from: spec.from, to: spec.to })].filter(Boolean).join(" · ")} hint={say("Click to look closer")}>
      {rows ? (
        <table className="w-full">
          <thead><tr className="text-muted-foreground"><th />{[say("Trades"), say("Win rate"), say("Net P&L")].map(h => <th key={h} className={cn(cell, "font-normal")}>{h}</th>)}</tr></thead>
          <tbody>{rows.map(([k, s]) => <tr key={k} className="font-medium"><td className="py-px font-normal text-muted-foreground">{names(by, k)}</td><td className={cell}><Fig u="count" v={s.trades} /></td><td className={cell}><Fig u="pct" v={s.winRate} /></td><td className={cell}><Fig u="money" v={s.net} /></td></tr>)}</tbody>
        </table>
      ) : !isError && <Waiting />}
    </TipBox>
  );
}

/** The trades of a day, a coin or a list, for whatever stands for them. `lines` take the place of the five figures. */
export function TradesTip({ title, sub, from, to, where, keep, hint, lines, m, skip, caption }: {
  title: ReactNode; sub?: ReactNode; from: string; to: string; where?: Where; keep?: (t: SourceTrade) => boolean; hint?: string; lines?: (TipLine | false)[]; m?: MeasureKey; skip?: Dim[]; caption?: string;
}) {
  const { trades, isError } = useTrades(from, to);
  const mine = useMemo(() => trades?.filter(t => matches(t, where) && (!keep || keep(t))) ?? null, [trades]); // eslint-disable-line react-hooks/exhaustive-deps
  const about = sub ?? (!lines && mine?.length === 0 ? say("No finished trades") : undefined);
  return <TipBox title={title} sub={about} hint={hint} lines={lines ?? (mine?.length ? sumLines(sums(mine)) : [])}>{!!sub && !lines && mine?.length === 0 && <p>{say("No finished trades")}</p>}{caption && !!mine?.length && <p className="text-muted-foreground">{caption}</p>}{mine ? <Inside trades={mine} m={m} skip={skip} /> : !isError && <Waiting />}</TipBox>;
}

const price = (n: number) => <Ltr>{n.toLocaleString("en-US", { maximumSignificantDigits: 7 })}</Ltr>;
type TipTrade = Pick<ReportTrade, "symbol" | "side" | "market" | "at" | "closedAt" | "gross" | "fees" | "net" | "habit" | "mood" | "planFollowed"> & Partial<Pick<ReportTrade, "entry" | "exit" | "size" | "lots">>;
/** Everything about one trade. */
export function TradeTip({ t, hint }: { t: TipTrade; hint?: string }) {
  const names = useDimNames(), open = !t.closedAt;
  return (
    <TipBox hint={hint} title={<span className="flex items-center gap-1.5"><CoinLogo symbol={t.symbol} size={16} /><bdi>{t.symbol}</bdi></span>}
      sub={`${names("side", t.side)} · ${names("market", t.market.toLowerCase())}`}
      lines={[
        { name: say("Opened"), value: when(t.at, { dateStyle: "medium", timeStyle: "short" }) },
        { name: say("Time held"), value: open ? say("Still open") : spanText((Date.parse(t.closedAt!) - Date.parse(t.at)) / 60_000) },
        t.entry != null && { name: say("Entry"), value: price(t.entry) }, t.exit != null && { name: say("Exit"), value: price(t.exit) }, t.size != null && { name: say("Size"), value: t.lots ? sizeText(t.size, t.lots) : price(t.size) },
        !open && { name: say("Before fees"), value: <Amount v={t.gross} /> }, { name: say("Fees"), value: <Amount v={-t.fees} /> },
        !!t.habit && { name: say("Habit"), value: names("habit", t.habit) }, !!t.mood && { name: say("Mood"), value: names("mood", t.mood) }, t.planFollowed != null && { name: say("On plan?"), value: names("plan", t.planFollowed ? "yes" : "no") },
        !open && { name: say("Net P&L"), value: <Amount v={t.net} />, strong: true },
      ]} />
  );
}

/** The biggest win or loss among the trades of these dates. */
export function TopTradeTip({ way, from, to, where }: { way: "best" | "worst"; from: string; to: string; where?: Where }) {
  const { trades, isError } = useTrades(from, to), t = trades && topTrade(trades, where, way);
  return t ? <TradeTip t={t} hint={say("Click to open the trade")} /> : <TipBox title={say("Trade")}>{!trades && !isError ? <Waiting /> : <p>{say("No trades")}</p>}</TipBox>;
}

interface Story { trade: { symbol: string; direction: string; instrumentType: string; timestamp: string; closedAt: string | null; positionSize: number; lots?: number | null; entryPrice: number; exitPrice: number | null; fees: number; net: number | null; mood: string | null; planFollowed: boolean | null; isOpen: boolean }; habits: string[] }
/** One trade a link leads to: from a list that is here, else asked for. */
export function TradeByIdTip({ id }: { id: number }) {
  const client = useQueryClient(), here = useMemo(() => tradeHere(client, id), [client, id]);
  const { data, isError } = useQuery<Story>({ queryKey: ["trade-story", String(id)], queryFn: () => getJson(`/api/trade-story/${id}`), enabled: !here, staleTime: 30_000 });
  const hint = say("Click to open the trade");
  if (here) return <TradeTip t={here} hint={hint} />;
  if (!data) return isError ? <TipBox title={hint} /> : <TipBox title={say("Trade")}><Waiting /></TipBox>;
  const t = data.trade, net = t.net ?? 0;
  return <TradeTip hint={hint} t={{ symbol: t.symbol, side: /long|buy/i.test(t.direction) ? "long" : "short", market: t.instrumentType, at: t.timestamp, closedAt: t.isOpen ? null : t.closedAt, entry: t.entryPrice, exit: t.exitPrice, size: t.positionSize, lots: t.lots,
    fees: t.fees, net, gross: net + t.fees, habit: data.habits[0] ?? null, mood: t.mood, planFollowed: t.planFollowed }} />;
}

/** The links that lead to trades, by their address: a trade, a day, a coin, or a list with dates. */
export function linkTip(href: string): ReactNode {
  const url = new URL(href, window.location.origin), trade = /\/trade\/(\d+)$/.exec(url.pathname), day = /\/day\/(\d{4}-\d\d-\d\d)$/.exec(url.pathname);
  if (trade) return <TradeByIdTip id={Number(trade[1])} />;
  if (day) return <TradesTip title={when(day[1] + "T12:00:00", { weekday: "long", day: "numeric", month: "long", year: "numeric" })} from={day[1]} to={day[1]} hint={say("Click to open the day")} />;
  const q = url.searchParams, from = q.get("from"), to = q.get("to"), coin = /\/coin\/([^/]+)$/.exec(url.pathname)?.[1];
  if (coin) { const c = decodeURIComponent(coin); return from && to ? <TradesTip title={<span className="flex items-center gap-1.5"><CoinLogo symbol={c} size={16} /><bdi>{c}</bdi></span>} sub={daysText({ from, to })} from={from} to={to} where={{ coin: c }} skip={["coin"]} hint={say("Click to open this coin's page")} /> : null; }
  const known = ["from", "to", "symbol", "asset", "market", "exchange", "side", "held", "sort", "result"], result = q.get("result");
  if (!url.pathname.endsWith("/trades") || !from || !to || [...q.keys()].some(k => !known.includes(k) && q.get(k))) return null;
  const asset = q.get("asset"), symbol = q.get("symbol"), where: Where = Object.fromEntries(Object.entries({ q: asset, symbol, market: q.get("market"), exchange: q.get("exchange"), side: q.get("side"), held: q.get("held") }).filter(([, v]) => v));
  return <TradesTip title={symbol ? <span className="flex items-center gap-1.5"><CoinLogo symbol={coinOf(symbol)} size={16} /><bdi>{symbol}</bdi></span> : asset ?? say("Trades")} sub={daysText({ from, to })} from={from} to={to} where={where} keep={result ? t => (result === "won" ? t.net > 0 : result === "lost" ? t.net < 0 : result !== "liquidated" || !!t.liquidated) : undefined} hint={say("Click to see these trades")} />;
}
