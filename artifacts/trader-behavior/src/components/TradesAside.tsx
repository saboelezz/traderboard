import { useMemo, useState, type ReactNode } from "react";
import { Link } from "wouter";
import { Tag } from "lucide-react";
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Amount } from "@/components/Amount";
import { CoinLogo } from "@/components/CoinLogo";
import { CURSOR, hover, tipOf } from "@/components/FollowTip";
import { Panel, ShareBar } from "@/components/Panel";
import { TipBox, TradeByIdTip } from "@/components/Tips";
import { say, when, percent } from "@/lib/say";
import { ends, GROUPINGS, groupTrades, tagging, type Grouping, type GroupSum, type ListedTrade } from "@/lib/trade-groups";


/** Beside the list of the Trades page: what made its result, its two ends, and its tags. All of it follows the page's filters. */

const BY: Record<Grouping, () => string> = { coin: () => say("Coin"), side: () => say("Long or short"), held: () => say("Held for"), leverage: () => say("Leverage"), weekday: () => say("Weekday") };
const HELD: Record<string, () => string> = { hour: () => say("Under 1 hour"), day: () => say("1 to 24 hours"), week: () => say("1 to 7 days"), longer: () => say("Over 7 days"), unknown: () => say("Not known") };
const FEW = 6;
const pct = (a: number, b: number) => percent(Math.round((a / b) * 100));
const noon = (day: string) => `${day}T12:00:00`;

export default function TradesAside({ items, by, onBy, onGroup, onTag, onUntagged }: { items: ListedTrade[]; by: Grouping; onBy: (by: Grouping) => void; onGroup: (by: Grouping, key: string) => void; onTag: (tag: string) => void; onUntagged: () => void }) {
  return <><MadeOf items={items} by={by} onBy={onBy} onGroup={onGroup} /><Ends items={items} /><Tags items={items} onTag={onTag} onUntagged={onUntagged} /></>;
}

function MadeOf({ items, by, onBy, onGroup }: { items: ListedTrade[]; by: Grouping; onBy: (by: Grouping) => void; onGroup: (by: Grouping, key: string) => void }) {
  const [all, setAll] = useState(false);
  const groups = useMemo(() => groupTrades(items, by), [items, by]), most = Math.max(...groups.map(g => Math.abs(g.net)), 0);
  const name = (g: GroupSum): ReactNode => (by === "coin" ? <span className="inline-flex items-center gap-1.5"><CoinLogo symbol={g.key} size={16} /><bdi dir="ltr">{g.key}</bdi></span>
    : by === "side" ? (g.key === "long" ? say("Long") : say("Short")) : by === "held" ? HELD[g.key]() : by === "leverage" ? <bdi dir="ltr">{g.key.replace("-", "–")}×</bdi> : when(new Date(2023, 0, 1 + Number(g.key)), { weekday: "long" }));
  const bar = (g: GroupSum) => <ShareBar name={name(g)} note={g.n.toLocaleString("en-US")} v={g.net} most={most} value={<Amount v={g.net} />} />;
  const tip = (g: GroupSum, click: boolean) => hover(() => <TipBox title={name(g)} hint={click ? say("Click to see only these") : undefined} lines={[{ name: say("Trades"), value: g.n.toLocaleString("en-US") }, { name: say("Win rate"), value: pct(g.wins, g.n) }, { name: say("Average trade"), value: <Amount v={g.net / g.n} />, strong: true }]} />);
  return (
    <Panel folds title={say("What made this result")} aside={
      <select aria-label={say("What made this result")} value={by} onChange={e => { onBy(e.target.value as Grouping); setAll(false); }} className="h-7 rounded-md border border-input bg-background px-1.5 text-xs text-foreground">
        {GROUPINGS.map(k => <option key={k} value={k}>{BY[k]()}</option>)}
      </select>}>
      {!groups.length ? <p className="text-sm text-muted-foreground">{say("No finished trades here yet.")}</p> : (
        <ul className="-mx-2 space-y-0.5">{(all ? groups : groups.slice(0, by === "weekday" ? 7 : FEW)).map(g => {
          // The list has no weekday filter, and trades without a closing time cannot be asked for.
          const click = by !== "weekday" && g.key !== "unknown";
          return <li key={g.key} {...tip(g, click)}>{click ? <button type="button" onClick={() => onGroup(by, g.key)} className="block w-full rounded-lg px-2 py-1 text-start hover:bg-muted/50">{bar(g)}</button> : <div className="px-2 py-1">{bar(g)}</div>}</li>;
        })}</ul>
      )}
      {by === "coin" && groups.length > FEW && <button type="button" onClick={() => setAll(!all)} className="mt-1 text-xs font-semibold text-primary hover:underline">{all ? say("Show fewer") : say("Show all {n}", { n: groups.length })}</button>}
    </Panel>
  );
}

function Ends({ items }: { items: ListedTrade[] }) {
  const { best, toughest } = useMemo(() => ends(items), [items]);
  if (!best) return null;
  const line = (label: string, t: ListedTrade) => (
    <Link href={`/trade/${t.id}`} {...hover(() => <TradeByIdTip id={t.id} />)} className="-mx-2 flex items-center justify-between gap-3 rounded-lg px-2 py-1.5 hover:bg-muted/50">
      <span className="flex min-w-0 items-center gap-2"><CoinLogo symbol={t.symbol} size={22} />
        <span className="min-w-0 leading-tight"><span className="block text-[11px] text-muted-foreground">{label}</span><bdi dir="ltr" className="block truncate text-sm font-semibold">{t.symbol}</bdi></span></span>
      <span className="shrink-0 text-end leading-tight"><Amount v={t.netPnl!} className="block text-sm font-semibold" /><span className="block text-[11px] text-muted-foreground">{when(noon(t.day), { dateStyle: "medium" })}</span></span>
    </Link>
  );
  return <Panel folds title={say("Best and toughest")}>{line(say("Best trade"), best)}{toughest && line(say("Toughest trade"), toughest)}</Panel>;
}

function Tags({ items, onTag, onUntagged }: { items: ListedTrade[]; onTag: (tag: string) => void; onUntagged: () => void }) {
  const { tagged, weeks, top } = useMemo(() => tagging(items), [items]), left = items.length - tagged;
  if (!items.length) return null;
  return (
    <Panel folds icon={Tag} title={say("Tags")} aside={<span className="text-sm font-semibold">{say("{pct} tagged", { pct: pct(tagged, items.length) })}</span>}>
      <div className="space-y-3">
        <span aria-hidden className="block h-1.5 rounded-full bg-muted"><span className="block h-full rounded-full bg-primary" style={{ width: pct(tagged, items.length) }} /></span>
        {top.length ? (
          <div className="flex flex-wrap gap-1.5">{top.slice(0, 8).map(g => (
            <button key={g.tag} type="button" onClick={() => onTag(g.tag)} {...hover(() => <TipBox title={say(g.tag)} hint={say("Click to see only these")} lines={[{ name: say("Trades"), value: g.n }, g.net != null && { name: say("Net P&L"), value: <Amount v={g.net} />, strong: true }]} />)}
              className="rounded-full border border-border px-2.5 py-0.5 text-xs hover:border-primary/60 hover:bg-muted/50"><bdi>{say(g.tag)}</bdi> <span className="text-muted-foreground">{g.n.toLocaleString("en-US")}</span></button>
          ))}</div>
        ) : <p className="text-xs text-muted-foreground">{say("Add a tag such as the strategy to a trade, and Strategies will compare them.")}</p>}
        {left > 0 && tagged > 0 && <button type="button" onClick={onUntagged} className="block text-xs font-semibold text-primary hover:underline">{say("Without a tag: {n}", { n: left.toLocaleString("en-US") })}</button>}
        {top.length > 0 && <Link href="/strategies?by=tag" className="block text-xs font-semibold text-primary hover:underline">{say("Compare your tags in Strategies")}</Link>}
        {weeks.length > 1 && tagged > 0 && (
          <details className="text-xs">
            <summary className="cursor-pointer list-none text-primary hover:underline">{say("Week by week")}</summary>
            <div dir="ltr" className="pt-2"><ResponsiveContainer width="100%" height={90}>
              <BarChart data={weeks.map(w => ({ ...w, share: w.tagged / w.n }))} margin={{ top: 4, right: 0, left: 0, bottom: 0 }}>
                <XAxis dataKey="week" tick={{ fontSize: 10, fill: "hsl(var(--muted-foreground))" }} tickLine={false} axisLine={false} minTickGap={24} tickFormatter={v => when(noon(v), { month: "short", day: "numeric" })} />
                <YAxis hide domain={[0, 1]} />
                <Tooltip isAnimationActive={false} cursor={CURSOR} content={tipOf<(typeof weeks)[number]>(w => (
                  <TipBox title={say("Week of {date}", { date: when(noon(w.week), { dateStyle: "medium" }) })} lines={[{ name: say("Trades"), value: w.n }, { name: say("With a tag"), value: w.tagged }]} />
                ))} />
                <Bar dataKey="share" radius={[3, 3, 0, 0]} maxBarSize={16} fill="hsl(var(--primary))" isAnimationActive={false} />
              </BarChart>
            </ResponsiveContainer></div>
          </details>
        )}
      </div>
    </Panel>
  );
}

