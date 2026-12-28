import type { ReactNode } from "react";
import { Amount } from "@/components/Amount";
import { hover } from "@/components/FollowTip";
import { TD, TH } from "@/components/Panel";
import { ariaSort, SortButton, useSort } from "@/components/SortHead";
import { SourceScope, Sourced } from "@/components/Sourced";
import { TradesTip, VersusTip } from "@/components/Tips";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useReviewData, type Pattern } from "@/lib/review-data";
import { useReviewText, type ReviewKey } from "@/lib/review-text";
import { say, percent } from "@/lib/say";
import { sorted } from "@/lib/sort";
import { cards } from "@/lib/cards";
import { cn } from "@/lib/utils";

/** What each habit made or lost, side by side with the other trades. On Behavior; other pages show one line of it. */

const pct = (r: number | null) => (r == null ? "–" : percent(Math.round(r * 100)));
const Ltr = ({ children }: { children: ReactNode }) => <bdi dir="ltr" className="tabular-nums">{children}</bdi>;
const Money = ({ value }: { value: number | null }) => (value == null ? <>–</> : <Amount v={value} />);

function duration(minutes: number | null, rx: ReturnType<typeof useReviewText>) {
  if (minutes == null) return "-";
  if (minutes < 90) return rx("minutes", { n: Math.round(minutes) });
  if (minutes < 48 * 60) return rx("hours", { n: Math.round(minutes / 6) / 10 });
  return rx("daysShort", { n: Math.round(minutes / 144) / 10 });
}

export default function HabitResults({ from, to }: { from: string; to: string }) {
  const rx = useReviewText(), { data, isError, refetch } = useReviewData({ from, to });
  const [sort, setSort] = useSort("tb_review_habits", ["name", "net", "trades", "avg", "rate"] as const, { key: "net", down: false });
  if (isError) return <div className="space-y-3 text-sm"><p>{say("This could not be loaded.")}</p><Button size="sm" variant="outline" onClick={() => refetch()}>{say("Try again")}</Button></div>;
  if (!data) return <Skeleton className="h-48 rounded-lg" />;

  const seen = data.patterns.filter(p => p.trades > 0);
  // Chasing and lottery coins need coin prices; with none, the habit was not checked rather than not seen.
  const unchecked = data.patterns.filter(p => p.trades === 0 && p.detail.checked === 0);
  // Not every exchange tells of liquidations: "not seen" would be a guess there.
  const noForced = data.liquidationsUnread && data.patterns.some(p => p.id === "liquidated" && p.trades === 0);
  const unseen = data.patterns.filter(p => p.trades === 0 && p.detail.checked !== 0 && !(noForced && p.id === "liquidated"));
  const rule = (p: Pattern) => rx(`${p.id}Rule` as ReviewKey, {
    minutes: p.detail.minutes ?? "", times: p.detail.times ?? "", usual: p.detail.usualPerDay ?? "-",
    winner: duration(p.detail.winnerMinutes, rx),
    rise: p.detail.rise ?? "", jump: p.detail.jump ?? "", days: p.detail.days ?? "", checked: p.detail.checked ?? 0,
  });
  const value = (p: Pattern) => ({ name: rx(p.id), net: p.net, trades: p.trades, avg: p.avgNet, rate: p.winRate })[sort.key];
  const beside = (v: ReactNode) => <span className="block text-[11px] font-normal leading-4 text-muted-foreground">{v}</span>;
  const head = (id: typeof sort.key, label: string, names?: boolean) => <th aria-sort={ariaSort(sort, id)} className={cn(TH, names ? "text-start" : "text-end")}><SortButton id={id} label={label} sort={sort} onSort={setSort} names={names} /></th>;
  return (
    <SourceScope from={from} to={to}>
      <p className="mb-2 max-w-3xl text-xs text-muted-foreground">{seen.length > 0 ? say("Your trades in these dates, checked for habits that research links to losing money: what each one made or lost, next to your other trades.") : say("No costly habit in these dates. Well done.")}</p>
      {seen.length > 0 && (
        <div className="-mx-4 overflow-x-auto">
          <table ref={cards} className="cards w-full text-sm">
            <thead className="text-xs text-muted-foreground"><tr className="border-b border-border">{head("name", say("Habit"), true)}{head("net", rx("colResult"))}{head("trades", rx("colTrades"))}{head("avg", say("Average trade"))}{head("rate", rx("winRate"))}</tr></thead>
            <tbody>
              {sorted(seen, value, sort.down).map(p => (
                <tr key={p.id} className="border-b border-border/60 align-top last:border-0 hover:bg-muted/30" {...hover(() => (p.comparable ? (
                  <VersusTip title={rx(p.id)} names={[say("Other trades"), say("With it")]} change={say("Difference")} rows={[
                    [say("Trades"), "count", p.others, p.trades, true], [say("Win rate"), "pct", p.otherWinRate, p.winRate], [say("Average trade"), "money", p.otherAvgNet, p.avgNet]]} />
                ) : <TradesTip title={rx(p.id)} from={from} to={to} where={{ pattern: p.id }} />))}>
                  <td className={TD}>
                    <span className="font-medium">{rx(p.id)}</span>
                    {p.id === data.costliest && <span className="ms-2 whitespace-nowrap rounded-full bg-primary/10 px-2 py-0.5 text-[11px] font-medium text-primary">{rx("costliest")}</span>}
                    <span className="card-more block max-w-xl text-[11px] leading-4 text-muted-foreground">{rule(p)}{!p.comparable && <> {rx("tooFew", { n: 5 })}</>}</span>
                  </td>
                  <td className={cn(TD, "card-net whitespace-nowrap text-end font-semibold")}><Sourced m="net" name={rx(p.id)} where={{ pattern: p.id }}><Amount v={p.net} /></Sourced></td>
                  <td className={cn(TD, "text-end")}><Ltr>{p.trades.toLocaleString("en-US")}</Ltr></td>
                  <td className={cn(TD, "whitespace-nowrap text-end")}><Money value={p.avgNet} />{p.comparable && beside(<>{say("Other trades")}: <Money value={p.otherAvgNet} /></>)}</td>
                  <td className={cn(TD, "whitespace-nowrap text-end")}><Ltr>{pct(p.winRate)}</Ltr>{p.comparable && beside(<>{say("Other trades")}: <Ltr>{pct(p.otherWinRate)}</Ltr></>)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <div className="mt-2 space-y-1 text-xs text-muted-foreground">
        {data.overlap > 0 && <p>{say("[n|One trade shows|# trades show] more than one habit and [n|counts|count] under each of them here, so these results overlap. On the other pages a trade counts once, under its first habit.", { n: data.overlap })}</p>}
        {unseen.length > 0 && <p>{rx("notSeen")} {unseen.map(p => rx(p.id)).join(" · ")}</p>}
        {unchecked.length > 0 && <p>{rx("notChecked")} {unchecked.map(p => rx(p.id)).join(" · ")}</p>}
      </div>
    </SourceScope>
  );
}
