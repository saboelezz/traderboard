import { Sourced } from "@/components/Sourced";
import type { CSSProperties } from "react";
import { Link, useLocation } from "wouter";
import { Amount } from "@/components/Amount";
import { CoinLogo } from "@/components/CoinLogo";
import { hover } from "@/components/FollowTip";
import { TipBox, TradesTip } from "@/components/Tips";
import { coinPage, perCoin } from "@/lib/coins";
import { fold } from "@/lib/cards";
import { tinted, LEAST } from "@/lib/currency";
import { press } from "@/lib/press";
import { useNewestInView } from "@/components/SpanPicker";
import { periodHead, periodName, type Period, type SpanInfo } from "@/lib/span";
import { say } from "@/lib/say";
import { oneOf, useKept } from "@/lib/use-kept";
import { cn } from "@/lib/utils";

/** Coins over time: is a coin getting better or worse for you? */
export interface Cell { trades: number; wins: number; net: number | null }
export interface Coin { symbol: string; months: Cell[]; trades: number; wins: number; net: number; losingMonths: number; activeMonths: number }

const FIRST = 10;
type Sort = "best" | "worst" | "traded";
const SORTS: Record<Sort, { label: string; by: (a: Coin, b: Coin) => number }> = {
  best: { label: "Best first", by: (a, b) => b.net - a.net },
  worst: { label: "Toughest first", by: (a, b) => a.net - b.net },
  traded: { label: "Most traded", by: (a, b) => b.trades - a.trades },
};
/** A coin's pairs and contracts, spot and futures, in one row. */
export function coinRows(rows: { symbol: string; months: Cell[] }[]): Coin[] {
  return perCoin(rows, (symbol): Coin => ({ symbol, months: [], trades: 0, wins: 0, net: 0, losingMonths: 0, activeMonths: 0 }), (all, row) => {
    all.months = row.months.map((c, i) => { const was = all.months[i]; return !was || was.net == null ? { ...c } : c.net == null ? was : { trades: was.trades + c.trades, wins: was.wins + c.wins, net: was.net + c.net }; });
  }).map(c => {
    const had = c.months.filter(m => m.net != null), sum = (of: (m: Cell) => number) => had.reduce((a, m) => a + of(m), 0);
    return { ...c, trades: sum(m => m.trades), wins: sum(m => m.wins), net: sum(m => m.net!), losingMonths: had.filter(m => m.net! < 0).length, activeMonths: had.length };
  });
}
const capital = (s: string) => s.replace(/^./, c => c.toUpperCase());
const tone = (n: number) => (Math.abs(n) < LEAST ? "" : n > 0 ? "text-green-600 dark:text-green-400" : "text-red-600 dark:text-red-400");

/** One bar per period, up for money made and down for money lost, against the coin's own biggest. */
function Bars({ cells }: { cells: Cell[] }) {
  const top = Math.max(...cells.map(c => Math.abs(c.net ?? 0))) || 1;
  const w = cells.length > 26 ? 2 : cells.length > 13 ? 4 : 8, gap = cells.length > 13 ? 1 : 3, half = 14, width = cells.length * (w + gap) - gap;
  return (
    <svg width={width} height={half * 2} viewBox={`0 0 ${width} ${half * 2}`} className="inline-block align-middle max-w-none" aria-hidden="true">
      <line x1="0" x2={width} y1={half} y2={half} stroke="hsl(var(--border))" />
      {cells.map((c, i) => {
        if (c.net == null) return null;
        const h = Math.max(1.5, (Math.abs(c.net) / top) * (half - 1));
        return <rect key={i} x={i * (w + gap)} y={c.net >= 0 ? half - h : half} width={w} height={h} rx="1" fill={c.net >= 0 ? "var(--up-500)" : "var(--down-500)"} />;
      })}
    </svg>
  );
}

export function CoinTable({ info: data, coins: rows }: { info: SpanInfo & { months: Period[] }; coins: Coin[] }) {
  const [, go] = useLocation(), table = useNewestInView(data);
  const [sort, setSort] = useKept<Sort>("tb_sort_coins", "best", oneOf(["best", "worst", "traded"])), [all, setAll] = useKept("tb_all_coins", false, x => (typeof x === "boolean" ? x : null));
  const coins = [...rows].sort(SORTS[sort].by);
  const shown = all ? coins : coins.slice(0, FIRST);
  // One scale for the whole table, so the strongest colour is the biggest month of any coin.
  const top = Math.max(...coins.flatMap(c => c.months.map(m => Math.abs(m.net ?? 0)))) || 1;
  const { from, to } = data;
  return (
    <section ref={fold} className="fold rounded-xl border border-border bg-card">
      <div className="flex flex-wrap items-center justify-between gap-3 p-5 pb-3 max-md:p-4">
        <div>
          <h2 className="text-lg font-semibold max-md:text-base">{say("Coins over time")}</h2>
          <p className="text-xs text-muted-foreground">{say("Net P&L of each coin, period by period. Click an amount to see where it comes from.")}</p>
        </div>
        <select value={sort} onChange={e => setSort(e.target.value as Sort)} aria-label={say("Order of coins")} className="h-9 rounded-lg border border-border bg-card px-2.5 text-sm">
          {(Object.keys(SORTS) as Sort[]).map(s => <option key={s} value={s}>{say(SORTS[s].label)}</option>)}
        </select>
      </div>
      <div ref={table} className="overflow-x-auto">
        <table className="w-full text-sm border-separate border-spacing-0">
          <thead>
            <tr className="text-xs text-muted-foreground">
              <th className="sticky start-0 z-10 bg-card px-5 py-2 text-start font-medium">{say("Coin")}</th>
              <th className="px-2 py-2 text-start font-medium">{say("Trend")}</th>
              {data.months.map(m => {
                const h = periodHead(data.by, m);
                return <th key={m.month} {...hover(() => <TradesTip title={capital(periodName(data.by, m))} from={m.from} to={m.to} hint={say("Click to see these trades")} />)} {...press(() => go(`/trades?from=${m.from}&to=${m.to}`))} className="px-2 py-2 text-end font-medium whitespace-nowrap">{h.top}<span className="block text-[11px] font-normal">{h.sub || "\u00a0"}</span></th>;
              })}
              <th className="px-2 py-2 text-end font-medium">{say("Total")}</th>
              <th className="ps-2 pe-5 py-2 text-end font-medium">{say("Losing periods")}</th>
            </tr>
          </thead>
          <tbody>
            {coins.length === 0 && <tr><td colSpan={data.months.length + 4} className="border-t border-border/60 px-5 py-6 text-center text-muted-foreground">{say("No finished trades in this time.")}</td></tr>}
            {shown.map(c => (
              <tr key={c.symbol} {...hover(() => <TradesTip title={<span className="flex items-center gap-1.5"><CoinLogo symbol={c.symbol} size={16} /><bdi>{c.symbol}</bdi></span>} from={from} to={to} where={{ coin: c.symbol }} skip={["coin"]} />)}>
                <td className="sticky start-0 z-10 bg-card border-t border-border/60 px-5 py-1.5 whitespace-nowrap">
                  <Link href={coinPage(c.symbol, from, to)} className="font-medium text-primary hover:underline"><CoinLogo symbol={c.symbol} size={20} className="me-2" /><bdi dir="ltr">{c.symbol}</bdi></Link>
                </td>
                <td className="border-t border-border/60 px-2 py-1"><Bars cells={c.months} /></td>
                {c.months.map((m, i) => {
                  const month = data.months[i];
                  const quiet = m.net == null || Math.abs(m.net) < LEAST;
                  return (
                    <td key={month.month} style={quiet ? undefined : { "--heat": Math.abs(m.net!) / top } as CSSProperties}
                      className={cn("border-t border-border/60 text-end whitespace-nowrap", quiet ? "text-muted-foreground" : m.net! > 0 ? "heat-up" : "heat-down")}>
                      {m.net == null ? <span className="px-2">-</span> : (
                        <span className="block px-2 py-1.5"><Sourced m="net" name={say("Net P&L")} from={month.from} to={month.to} where={{ coin: c.symbol }}><bdi dir="ltr" className="tabular-nums">{tinted(m.net)}</bdi></Sourced></span>
                      )}
                    </td>
                  );
                })}
                <td className="border-t border-border/60 px-2 text-end font-semibold whitespace-nowrap"><Sourced m="net" name={say("Net P&L")} from={from} to={to} where={{ coin: c.symbol }}><bdi dir="ltr" className={cn("tabular-nums", tone(c.net))}>{tinted(c.net)}</bdi></Sourced></td>
                <td className="border-t border-border/60 ps-2 pe-5 text-end whitespace-nowrap text-muted-foreground" {...hover(() => {
                  const had = c.months.flatMap((m, i) => (m.net == null ? [] : [{ net: m.net, name: capital(periodName(data.by, data.months[i])) }])).sort((a, b) => b.net - a.net), best = had[0], worst = had[had.length - 1];
                  return <TipBox title={c.symbol} lines={[had.length > 1 && { name: say("Best: {x}", { x: best.name }), value: <Amount v={best.net} /> }, had.length > 1 && { name: say("Toughest: {x}", { x: worst.name }), value: <Amount v={worst.net} /> }]} />;
                })}>{say("{a} of {b}", { a: c.losingMonths, b: c.activeMonths })}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="p-5 pt-3 text-xs text-muted-foreground space-y-2">
        {coins.length > FIRST && <button type="button" onClick={() => setAll(!all)} className="text-sm text-primary hover:underline">{all ? say("Show fewer coins") : say("Show all coins: {n}", { n: coins.length })}</button>}
        <p>{say("The stronger the color, the bigger the amount against every coin in the table. The small bars compare a coin only with itself. Losing periods counts only those in which you traded the coin.")}</p>
      </div>
    </section>
  );
}
