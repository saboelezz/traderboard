import type { ReactNode } from "react";
import { Link } from "wouter";
import { useQuery } from "@tanstack/react-query";
import { Bar, CartesianGrid, Cell, ComposedChart, LabelList, Line, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Amount, MoneyTick } from "@/components/Amount";
import { CoinLogo } from "@/components/CoinLogo";
import { coinRows, type Coin } from "@/components/CoinMonths";
import { CURSOR, hover, tipOf } from "@/components/FollowTip";
import { TipBox, TradesTip, Went } from "@/components/Tips";
import type { Breakdown, Column } from "@/pages/PnlBreakdown";
import { coinPage } from "@/lib/coins";
import { amtShort, bare, LEAST, numberStyle } from "@/lib/currency";
import { getJson } from "@/lib/get-json";
import { useReviewText } from "@/lib/review-text";
import { Sourced } from "@/components/Sourced";
import { say, percent } from "@/lib/say";
import type { MeasureKey, Where } from "@/lib/source";
import { openSource } from "@/lib/source-view";
import { periodHead, periodName } from "@/lib/span";
import { someOf, useKept } from "@/lib/use-kept";
import { cn } from "@/lib/utils";

/**
 * The charts of the P&L Statement page: each period's gains,
 * losses and fees, how they add up to the result, two periods side by side, and what each coin added.
 * All from the statement's own columns, so every figure is also in the table below.
 */
const UP = "var(--up-500)", DOWN = "var(--down-500)", FEES = "var(--series-2)", MUTED = "hsl(var(--muted-foreground))";
const TICK = { fontSize: 11, fill: MUTED };
const SELECT = "h-8 rounded-lg border border-border bg-card px-2 text-sm font-medium";

const Card = ({ title, about, side, children, className }: { title: string; about?: ReactNode; side?: ReactNode; children: ReactNode; className?: string }) => (
  <section className={cn("rounded-xl border border-border bg-card p-4 min-w-0 space-y-3", className)} aria-label={title}>
    <div className="flex flex-wrap items-start justify-between gap-2">
      <div><h2 className="font-semibold">{title}</h2>{about && <p className="text-xs text-muted-foreground">{about}</p>}</div>
      {side}
    </div>
    {children}
  </section>
);
const Key = ({ c, line, children }: { c: string; line?: boolean; children: ReactNode }) => (
  <span className="inline-flex items-center gap-1.5"><span aria-hidden className={cn("rounded-sm", line ? "h-0.5 w-3.5" : "h-3 w-3")} style={{ background: c }} />{children}</span>
);

export default function PnlReport({ data, query, behaviour }: { data: Breakdown; query: string; behaviour: boolean }) {
  const { months, total, by } = data;
  const [pick, setPick] = useKept("tb_pnl_pick", "total", x => (typeof x === "string" ? x : null));
  const chosen = months.find(m => m.month === pick) ?? total;
  const name = (c: Column) => (c.month === "total" ? say("All periods") : periodName(by, c).replace(/^./, x => x.toUpperCase()));
  const choose = (
    <select value={chosen.month} onChange={e => setPick(e.target.value)} aria-label={say("Period")} className={SELECT}>
      <option value="total">{say("All periods")}</option>
      {[...months].reverse().filter(m => m.finished).map(m => <option key={m.month} value={m.month}>{name(m)}</option>)}
    </select>
  );
  if (behaviour) return <Steps how="habit" column={chosen} title={name(chosen)} choose={choose} />;
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Periods data={data} name={name} picked={chosen.month} onPick={m => setPick(m === pick ? "total" : m)} />
      <Steps how="money" column={chosen} title={name(chosen)} choose={choose} />
      <Compare months={months} name={name} />
      <Coins query={query} span={chosen} index={months.findIndex(m => m.month === chosen.month)} title={name(chosen)} choose={choose} />
    </div>
  );
}

function Periods({ data, name, picked, onPick }: { data: Breakdown; name: (c: Column) => string; picked: string; onPick: (month: string) => void }) {
  const rows = data.months.map(c => ({ c, key: c.month, won: c.winGross, lost: c.lossGross, fees: -c.feesTotal, net: c.finished ? c.net : null }));
  const heads = new Map(data.months.map(c => [c.month, periodHead(data.by, c)]));
  const dim = (key: string) => (picked === "total" || picked === key ? 1 : 0.35);
  return (
    <Card title={say("Each period")} about={say("Click a period to see it in the other charts.")}
      side={<div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground"><Key c={UP}>{say("Won")}</Key><Key c={DOWN}>{say("Lost")}</Key><Key c={FEES}>{say("Fees")}</Key><Key c="hsl(var(--foreground))" line>{say("Net P&L")}</Key></div>}>
      <div dir="ltr" className="h-72 cursor-pointer">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={rows} stackOffset="sign" margin={{ top: 6, right: 4, bottom: 0, left: 0 }}
            onClick={(e: { activeTooltipIndex?: number } | null) => { const r = rows[e?.activeTooltipIndex ?? -1]; if (r?.c.finished) onPick(r.key); }}>
            <CartesianGrid vertical={false} stroke="hsl(var(--border))" />
            <XAxis dataKey="key" tickFormatter={(k: string) => heads.get(k)?.top ?? ""} tick={TICK} tickLine={false} axisLine={false} minTickGap={12} />
            <YAxis width={52} tick={<MoneyTick size={11} />} tickLine={false} axisLine={false} />
            <Tooltip isAnimationActive={false} cursor={CURSOR} content={tipOf<(typeof rows)[number]>(r => (
              <TradesTip title={name(r.c)} from={r.c.from} to={r.c.to} hint={r.c.finished ? say("Click to see it in the other charts.") : undefined}
                lines={[{ name: say("Won"), value: <Amount v={r.won} /> }, { name: say("Lost"), value: <Amount v={r.lost} /> }, { name: say("Fees"), value: <Amount v={r.fees} /> }, { name: say("Net P&L"), value: <Amount v={r.c.net} />, strong: true }]} />
            ))} />
            <ReferenceLine y={0} stroke={MUTED} />
            {([["won", UP], ["lost", DOWN], ["fees", FEES]] as const).map(([k, fill]) => (
              <Bar key={k} dataKey={k} stackId="a" fill={fill} stroke="hsl(var(--card))" strokeWidth={1} maxBarSize={44} isAnimationActive={false}>
                {rows.map(r => <Cell key={r.key} fillOpacity={dim(r.key)} />)}
              </Bar>
            ))}
            <Line dataKey="net" stroke="hsl(var(--foreground))" strokeWidth={2} dot={{ r: 3, fill: "hsl(var(--card))" }} connectNulls isAnimationActive={false} />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </Card>
  );
}

/** Steps from nothing to the result: by gains, losses and fees, or by habit. */
function Steps({ how, column: c, title, choose }: { how: "money" | "habit"; column: Column; title: string; choose: ReactNode }) {
  const rv = useReviewText();
  const parts: { name: string; v: number; fill?: string; m: MeasureKey; where?: Where }[] = how === "money"
    ? [
      { name: say("Won"), v: c.winGross, m: "won" }, { name: say("Lost"), v: c.lossGross, m: "lost" }, { name: say("Fees"), v: -c.feesTotal, fill: FEES, m: "fees" },
    ]
    : [
      { name: say("No habit"), v: c.other.net, m: "net", where: { habit: "none" } },
      ...c.habits.filter(h => h.trades > 0).sort((a, b) => a.net - b.net).map(h => ({ name: rv(h.id), v: h.net, m: "net" as const, where: { habit: h.id } })),
    ];
  let at = 0;
  const rows = [...parts.map(p => { const from = at; at += p.v; return { ...p, range: [from, at] }; }), { name: say("Net P&L"), v: c.net, range: [0, c.net], fill: undefined, m: "net" as const, where: undefined }];
  return (
    <Card title={say("How the result adds up")} about={title}
      side={choose}>
      <div dir="ltr" className="h-72">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={rows} layout="vertical" margin={{ top: 0, right: numberStyle() === "short" ? 48 : 92, bottom: 0, left: 0 }} className="cursor-pointer"
            onClick={(e: { activeTooltipIndex?: number } | null) => { const r = rows[e?.activeTooltipIndex ?? -1]; if (r && c.finished) openSource({ name: r.name, measure: r.m, from: c.from, to: c.to, where: r.where }); }}>
            <CartesianGrid horizontal={false} stroke="hsl(var(--border))" />
            <XAxis type="number" hide domain={["dataMin", "dataMax"]} />
            <YAxis type="category" dataKey="name" width={how === "money" ? 90 : 200} tick={{ fontSize: 12, fill: "hsl(var(--foreground))" }} tickLine={false} axisLine={false} interval={0} />
            <Tooltip isAnimationActive={false} cursor={CURSOR} content={tipOf<(typeof rows)[number]>(r => (
              <TradesTip title={r.name} sub={title} from={c.from} to={c.to} where={r.where} m={r.m} hint={c.finished ? say("Click to look closer") : undefined}
                lines={[{ name: say("Amount"), value: <Amount v={r.v} /> }, { name: say("Total so far"), value: <Amount v={r.range[1]} /> }]} />
            ))} />
            <ReferenceLine x={0} stroke={MUTED} />
            <Bar dataKey="range" radius={3} maxBarSize={30} minPointSize={2} isAnimationActive={false}>
              {rows.map(r => <Cell key={r.name} fill={r.fill ?? (r.v >= 0 ? UP : DOWN)} />)}
              <LabelList content={({ x, y, width, height, index }) => {
                const r = rows[index ?? -1]; if (!r) return null;
                const a = Number(x), w = Number(width);
                return <text x={Math.max(a, a + w) + 6} y={Number(y) + Number(height) / 2} dy="0.355em" fontSize={12} fontWeight={600} className={r.v >= 0 ? "fill-emerald-600 dark:fill-emerald-400" : "fill-red-600 dark:fill-red-400"}>{bare(amtShort(r.v))}</text>;
              }} />
            </Bar>
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </Card>
  );
}

function Compare({ months, name }: { months: Column[]; name: (c: Column) => string }) {
  const used = months.filter(m => m.finished);
  // Two whole periods make the fairest start; a running one can be chosen.
  const whole = used.filter(m => !m.partial && !m.cut), start = (whole.length >= 2 ? whole : used).slice(-2);
  const [ids, setIds] = useKept<[string, string] | null>("tb_pnl_compare", null, x => (someOf(x)?.length === 2 ? (x as [string, string]) : null));
  const a = used.find(m => m.month === ids?.[0]) ?? start[0], b = used.find(m => m.month === ids?.[1]) ?? start[1];
  if (used.length < 2 || !a || !b) return <Card title={say("Compare two periods")}><p className="text-sm text-muted-foreground">{say("This needs two periods with finished trades. Choose a longer time or smaller steps.")}</p></Card>;
  const pickOne = (v: Column, i: 0 | 1) => (
    <select value={v.month} onChange={e => setIds(i ? [a.month, e.target.value] : [e.target.value, b.month])} aria-label={i ? say("Second period") : say("First period")} className={cn(SELECT, "max-w-[10rem]")}>
      {[...used].reverse().map(m => <option key={m.month} value={m.month}>{name(m)}</option>)}
    </select>
  );
  const lines: [string, (c: Column) => number, boolean, MeasureKey][] = [
    [say("Won"), c => c.winGross, false, "won"], [say("Lost"), c => c.lossGross, false, "lost"], [say("Fees"), c => -c.feesTotal, false, "fees"],
    [say("Net P&L"), c => c.net, true, "net"], [say("Average trade"), c => c.net / c.finished, false, "avg"],
  ];
  const change = b.net - a.net, points = Math.round(b.winRate! * 100) - Math.round(a.winRate! * 100);
  // What moved the result most, in the direction it moved.
  const drivers = [
    { d: b.winGross - a.winGross, up: say("winning trades made more"), down: say("winning trades made less") },
    { d: b.lossGross - a.lossGross, up: say("losing trades cost less"), down: say("losing trades cost more") },
    { d: a.feesTotal - b.feesTotal, up: say("fees were lower"), down: say("fees were higher") },
  ].sort((x, y) => (change >= 0 ? y.d - x.d : x.d - y.d))[0];
  const cell = "border-t border-border/60 px-2 py-1.5 text-end whitespace-nowrap";
  return (
    <Card title={say("Compare two periods")} side={<div className="flex items-center gap-2 text-sm">{pickOne(a, 0)}<span className="text-muted-foreground">{say("with")}</span>{pickOne(b, 1)}</div>}>
      {a.month !== b.month && Math.abs(change) >= LEAST && (
        <p className="rounded-lg bg-muted px-3 py-2 text-sm">
          {change > 0 ? say("The second period is better by") : say("The second period is worse by")} <Amount v={change} className="font-semibold" />. {say("Main reason: {reason}.", { reason: change > 0 ? drivers.up : drivers.down })}
        </p>
      )}
      <table className="w-full text-sm">
        <thead><tr className="text-xs text-muted-foreground"><th /><th className="px-2 pb-1 text-end font-medium">{name(a)}</th><th className="px-2 pb-1 text-end font-medium">{name(b)}</th><th className="px-2 pb-1 text-end font-medium">{say("Change")}</th></tr></thead>
        <tbody>
          {lines.map(([label, of, strong, m]) => (
            <tr key={label} className={cn(strong && "bg-muted font-semibold")}><td className={cn(cell, "text-start")}>{label}</td>{[a, b].map((c, i) => <td key={i} className={cell}><Sourced m={m} name={label} from={c.from} to={c.to}><Amount v={of(c)} /></Sourced></td>)}<td className={cell}><Amount v={of(b) - of(a)} /></td></tr>
          ))}
          <tr><td className={cn(cell, "text-start")}>{say("Finished trades")}</td>{[a, b].map((c, i) => <td key={i} className={cn(cell, "tabular-nums")}><Sourced m="trades" name={say("Finished trades")} from={c.from} to={c.to}>{c.finished}</Sourced></td>)}<td className={cn(cell, "tabular-nums")}><Went d={b.finished - a.finished}>{Math.abs(b.finished - a.finished)}</Went></td></tr>
          <tr><td className={cn(cell, "text-start")}>{say("Win rate")}</td>{[a, b].map((c, i) => <td key={i} className={cn(cell, "tabular-nums")}><Sourced m="winRate" name={say("Win rate")} from={c.from} to={c.to}>{percent(Math.round(c.winRate! * 100))}</Sourced></td>)}
            <td className={cn(cell, "tabular-nums")}><Went d={points}>{say("{n} points", { n: Math.abs(points) })}</Went></td></tr>
        </tbody>
      </table>
      {(a.partial || b.partial) && <p className="text-xs text-muted-foreground">{say("One of these periods is still running, so its amounts are not complete.")}</p>}
    </Card>
  );
}

const MAX_COINS = 8;
/** What each coin added to the chosen period: the biggest amounts first, the rest in one line. */
function Coins({ query, span, index, title, choose }: { query: string; span: Column; index: number; title: string; choose: ReactNode }) {
  const { data, isError } = useQuery<{ coins: Coin[] }>({ queryKey: ["coin-months", "report", query], queryFn: () => getJson(`/api/pnl-breakdown/coins?${query}`), staleTime: 30_000 });
  const all = coinRows(data?.coins ?? []).map(c => (index < 0 ? { symbol: c.symbol, net: c.net, trades: c.trades } : { symbol: c.symbol, net: c.months[index]?.net ?? 0, trades: c.months[index]?.trades ?? 0 }))
    .filter(c => c.trades > 0).sort((a, b) => Math.abs(b.net) - Math.abs(a.net));
  const shown = all.slice(0, all.length > MAX_COINS + 1 ? MAX_COINS : MAX_COINS + 1).sort((a, b) => b.net - a.net);
  const rest = all.slice(shown.length);
  const lines = [...shown, ...(rest.length ? [{ symbol: "", net: rest.reduce((s, c) => s + c.net, 0), trades: rest.reduce((s, c) => s + c.trades, 0) }] : [])];
  const top = Math.max(...lines.map(l => Math.abs(l.net)), 0.01);
  return (
    <Card title={say("What each coin added")} about={title} side={choose}>
      {isError ? <p className="text-sm text-muted-foreground">{say("The coins could not be loaded.")}</p> : (
        <ul className="space-y-3 text-sm">
          {lines.map(l => (
            <li key={l.symbol} className="grid grid-cols-[8.5rem_minmax(0,1fr)_4.5rem] items-center gap-2 rounded hover:bg-muted/50" {...hover(() => (l.symbol ? <TradesTip title={l.symbol} sub={title} from={span.from} to={span.to} where={{ coin: l.symbol }} />
              : <TipBox title={say("{n} other coins", { n: rest.length })} lines={[...rest.slice(0, 8).map(r => ({ name: r.symbol, value: <Amount v={r.net} /> })), { name: say("Net P&L"), value: <Amount v={l.net} />, strong: true }]} />))}>
              {l.symbol ? <Link href={coinPage(l.symbol, span.from, span.to)} className="inline-flex min-w-0 items-center gap-1.5 text-primary hover:underline"><CoinLogo symbol={l.symbol} size={16} className="" /><bdi dir="ltr" className="truncate">{l.symbol}</bdi></Link>
                : <span className="text-muted-foreground">{say("{n} other coins", { n: rest.length })}</span>}
              {/* Losses grow to one side of the middle line, gains to the other. */}
              <span aria-hidden className="grid h-4 grid-cols-2">
                <span className="flex justify-end border-e border-muted-foreground/60">{l.net < 0 && <span className="h-full rounded-s-sm" style={{ width: `${(-l.net / top) * 100}%`, background: DOWN }} />}</span>
                <span>{l.net > 0 && <span className="block h-full rounded-e-sm" style={{ width: `${(l.net / top) * 100}%`, background: UP }} />}</span>
              </span>
              <span className="text-end font-medium">{l.symbol ? <Sourced m="net" name={say("Net P&L")} from={span.from} to={span.to} where={{ coin: l.symbol }}><Amount v={l.net} /></Sourced> : <Amount v={l.net} />}</span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
