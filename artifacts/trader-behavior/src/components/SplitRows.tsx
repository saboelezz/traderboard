import { useMemo } from "react";
import { OUT } from "@/components/Amount";
import { CoinLogo } from "@/components/CoinLogo";
import { hover } from "@/components/FollowTip";
import { Ltr, Money, pct } from "@/components/MoneyBoard";
import { Inside, TipBox } from "@/components/Tips";
import { HELD, type Dim } from "@/lib/explore";
import { withMinus } from "@/lib/currency";
import { say } from "@/lib/say";
import { MEASURES, hasShares, isFeePart, type MeasureKey, type SourceTrade, type Unit } from "@/lib/source";
import { adds } from "@/lib/adds";
import { cn } from "@/lib/utils";

const whole = (n: number) => Math.round(n).toLocaleString("en-US");
/** A percentage below zero is red with a minus, like money. */
export const Figure = ({ u, v, className }: { u: Unit; v: number | null; className?: string }) =>
  v == null ? <span className={className}>–</span> : u === "money" ? <Money v={v} className={className} />
    : <Ltr className={cn(u === "pct" && v < 0 && OUT, className)}>{u === "pct" ? withMinus(v, pct(Math.abs(v))) : u === "ratio" ? v.toFixed(2) : whole(v)}</Ltr>;

/** Fees are neither made nor lost, and what is not money has a colour of its own. */
export const barColour = (u: Unit, spec: MeasureKey | null, v: number) => (spec && (spec === "fees" || spec === "avgFee" || spec === "feeShare" || isFeePart(spec)) ? "var(--series-2)" : u === "money" ? (v >= 0 ? "var(--up-500)" : "var(--down-500)") : "var(--series-1)");
export const grouped = (trades: SourceTrade[], keyOf: (t: SourceTrade) => string) => {
  const by = new Map<string, SourceTrade[]>();
  for (const t of trades) { const k = keyOf(t), list = by.get(k); if (list) list.push(t); else by.set(k, [t]); }
  return by;
};
export const partTip = (name: string, u: Unit, v: number | null, trades: SourceTrade[], on: boolean, dim: Dim, m: MeasureKey) => hover(() => (
  <TipBox title={name} hint={on ? say("Click again to clear") : say("Click to filter. Hold Ctrl to add.")}
    lines={[{ name: say("Amount"), value: <Figure u={u} v={v} className="font-semibold" /> }, { name: say("Trades"), value: <Ltr>{whole(trades.length)}</Ltr> }]}><Inside trades={trades} m={m} skip={[dim]} /></TipBox>
));

const ROWS = 8;
/** What a number is made of, one bar for each part. A click filters the rest of what is around it. */
export function SplitRows({ m: measure, dim, trades, keyOf, picked, name, whole: every, onWhole, onPick }: {
  m: MeasureKey; dim: Dim; trades: SourceTrade[]; keyOf: (t: SourceTrade) => string; picked: string[] | undefined; name: (k: string) => string;
  whole: boolean; onWhole: () => void; onPick: (key: string, add: boolean) => void;
}) {
  const m = MEASURES[measure];
  const rows = useMemo(() => {
    const list = [...grouped(trades, keyOf)].map(([k, ts]) => ({ k, ts, n: ts.length, v: m.of(ts) }));
    if (dim === "held") return list.sort((x, y) => (HELD as readonly string[]).indexOf(x.k) - (HELD as readonly string[]).indexOf(y.k));
    // A short list runs from best to worst. A long one starts with what matters most.
    const rank = (r: (typeof list)[number]) => (r.v == null ? -Infinity : list.length <= ROWS && !hasShares(measure) ? r.v : m.adds ? Math.abs(r.v) : r.n);
    return list.sort((x, y) => rank(y) - rank(x));
  }, [trades, keyOf, m, dim, measure]);
  const total = m.of(trades), top = Math.max(...rows.map(r => Math.abs(r.v ?? 0))) || 1;
  const both = rows.some(r => (r.v ?? 0) < 0) && rows.some(r => (r.v ?? 0) > 0);
  return (
    <div>
      <ul>
        {rows.slice(0, every ? undefined : ROWS).map(r => {
          const on = !!picked?.includes(r.k), v = r.v ?? 0, len = (Math.abs(v) / top) * (both ? 50 : 100);
          return (
            <li key={r.k}>
              <button type="button" aria-pressed={on} onClick={e => onPick(r.k, adds(e))} {...partTip(name(r.k), m.unit, r.v, r.ts, on, dim, measure)}
                className={cn("grid h-8 w-full grid-cols-[minmax(0,38%)_minmax(0,1fr)_auto] items-center gap-2 rounded-md px-1.5 text-start text-xs transition-[background-color,opacity] hover:bg-muted", on && "bg-primary/10 ring-1 ring-primary/40", !!picked?.length && !on && "opacity-40")}>
                <span className="flex min-w-0 items-center gap-1.5">{dim === "coin" && <CoinLogo symbol={r.k} size={16} />}<span className="line-clamp-2 leading-[14px]">{name(r.k)}</span></span>
                <span aria-hidden className="relative h-3">
                  {both && <span className="absolute inset-y-[-3px] start-1/2 w-px bg-border" />}
                  <span className="absolute inset-y-0 rounded-sm transition-[width] duration-300 motion-reduce:transition-none"
                    style={{ width: `${v === 0 ? 0 : Math.max(1, len)}%`, insetInlineStart: both ? `${v < 0 ? 50 - len : 50}%` : 0, background: barColour(m.unit, measure, v) }} />
                </span>
                <span className="min-w-20 text-end font-medium"><Figure u={m.unit} v={r.v} />{hasShares(measure) && total ? <span className="ms-1.5 inline-block w-8 text-muted-foreground">{pct(v / total)}</span> : null}</span>
              </button>
            </li>
          );
        })}
      </ul>
      {!every && rows.length > ROWS && <button type="button" onClick={onWhole} className="mt-1 text-xs font-medium text-primary hover:underline">{say("Show all {n}", { n: rows.length })}</button>}
    </div>
  );
}
