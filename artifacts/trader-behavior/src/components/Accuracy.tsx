import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, CheckCircle2 } from "lucide-react";
import { Amount } from "@/components/Amount";
import { Fill } from "@/components/Fill";
import { hover } from "@/components/FollowTip";
import { Tile } from "@/components/Panel";
import { TipBox } from "@/components/Tips";
import { dayText } from "@/lib/coverage";
import { amtSum } from "@/lib/currency";
import type { Health } from "@/lib/data-health";
import { getJson } from "@/lib/get-json";
import { useHealthTemplate } from "@/lib/health-text";
import { say, percent } from "@/lib/say";
import { cn } from "@/lib/utils";

/**
 * How accurate the numbers are: futures results against the exchange's own ledger, and every record checked for
 * missing parts and doubles. Data: GET /api/accuracy (api-python/traderboard/accuracy.py). The percentage is measured,
 * rounded down, and says what it could not check.
 */
interface Data {
  percent: number | null; days: number; daysExact: number; compared: number; different: number; from: string | null; to: string | null;
  differences: { kind: "day" | "trades"; day: string | null; symbol: string; ours: number; theirs: number }[];
  busy: boolean; trades: number; proven: number; wrong: number; records: number | null;
}
const useAccuracy = () => useQuery<Data>({ queryKey: ["accuracy"], queryFn: () => getJson("/api/accuracy"), staleTime: 60_000, refetchInterval: 5 * 60_000 });
const pct = (n: number) => percent(n.toFixed(n === 100 ? 0 : 1));
const tone = (n: number) => (n >= 99 ? "text-emerald-600 dark:text-emerald-400" : n >= 95 ? "text-amber-600 dark:text-amber-400" : "text-red-600 dark:text-red-400");
const n0 = (n: number) => n.toLocaleString("en-US");

/** At the head of Source Health: how right the numbers are, whether anything needs a look, and what the percentage is made of. */
export function AccuracyHead({ h }: { h: Health }) {
  const { data: d, isLoading } = useAccuracy(), T = useHealthTemplate(), ledger = d?.percent ?? null, records = d?.records ?? null, main = ledger ?? records;
  const B = ({ n }: { n: number }) => <bdi dir="ltr" className="tabular-nums">{n0(n)}</bdi>, small = "text-xs text-muted-foreground", good = h.issues === 0;
  const recordsTip = () => <TipBox title={say("Complete records, none doubled")} lines={[{ name: say("All trades"), value: n0(d?.trades ?? h.trades) }, { name: say("Complete"), value: n0((d?.trades ?? h.trades) - (d?.wrong ?? 0)) }, { name: say("To look at"), value: n0(d?.wrong ?? 0), strong: true }]} />;
  const ledgerTip = () => <TipBox title={say("Futures results that agree")} lines={[{ name: say("Money compared"), value: <bdi dir="ltr">{amtSum(d?.compared ?? 0)}</bdi> }, { name: say("Different"), value: <Amount v={-(d?.different ?? 0)} said /> }, { name: say("Trades checked this way"), value: n0(d?.proven ?? 0), strong: true }]} />;
  const finished = <Tile label={say("Finished trades")} value={n0(h.finished)} note={h.open ? say("{n} open", { n: n0(h.open) }) : undefined} />;
  return (
    <section className="rounded-xl border border-border bg-card p-4" id="accuracy">
      <div className="grid gap-x-6 gap-y-4 lg:grid-cols-[12rem_minmax(0,1fr)]">
        <div {...(main !== null && hover(ledger !== null ? ledgerTip : recordsTip))}>
          <p className={small}>{say("Data accuracy")}</p>
          <p className={cn("text-4xl font-bold leading-tight tabular-nums", main !== null && tone(main))}>{main !== null ? pct(main) : isLoading ? "…" : "–"}</p>
          <p className={small}>{ledger !== null ? say("Futures results that agree") : say("Complete records, none doubled")}</p>
        </div>
        <div className="min-w-0 space-y-3">
          <p className={cn("flex items-start gap-2 font-semibold", good ? "text-emerald-700 dark:text-emerald-400" : "text-amber-700 dark:text-amber-300")}>
            {good ? <CheckCircle2 aria-hidden className="mt-0.5 h-5 w-5 shrink-0" /> : <AlertTriangle aria-hidden className="mt-0.5 h-5 w-5 shrink-0" />}
            <span>{good ? <Fill text={T("allGood")} parts={{ n: <B n={h.trades} /> }} /> : <Fill text={T("someIssues")} parts={{ n: <B n={h.issues} />, t: <B n={h.trades} /> }} />}</span>
          </p>
          <div className="grid grid-cols-3 gap-3">
            {d && ledger !== null ? <>
              <Tile label={say("Trading days that match")} value={say("{a} of {b}", { a: n0(d.daysExact), b: n0(d.days) })} note={d.from && d.to ? `${dayText(d.from)} – ${dayText(d.to)}` : undefined}
                tip={() => <TipBox title={say("Trading days that match")} lines={[{ name: say("Days that match"), value: n0(d.daysExact) }, { name: say("Days with a difference"), value: n0(d.days - d.daysExact), strong: true }]} />} />
              <Tile label={say("Complete records, none doubled")} value={pct(records ?? 0)} note={d.wrong ? say("{n} to look at", { n: d.wrong }) : say("All {n} trades", { n: n0(d.trades) })} tip={recordsTip} />
              {finished}
            </> : <>
              {finished}
              <Tile label={say("From your exchange or files")} value={n0(h.imported)} />
              <Tile label={say("Added by hand")} value={n0(h.byHand)} />
            </>}
          </div>
        </div>
      </div>
      {d && main !== null && (
        <div className={cn("mt-3 space-y-1.5 border-t border-border pt-3", small)}>
          <p className="max-w-3xl">{ledger !== null
            ? say("The exchange keeps its own ledger with the result and fee of every futures trade. We compare it with your trades, day by day. Every dollar that differs lowers the percentage, and it is never rounded up.")
            : say("Your exchange or files give no separate ledger to compare the results with, so only the records themselves are checked.")}</p>
          {d.busy && <p className="text-primary">{say("Older years are still being compared, so the percentage can change.")}</p>}
          {ledger !== null && d.trades > d.proven && <p className="max-w-3xl">{say("{n} of {t} trades are not proven by a ledger: spot, open trades, days at the edge of what was read, and trades from files or other exchanges.", { n: n0(d.trades - d.proven), t: n0(d.trades) })}</p>}
        </div>
      )}
      {!!d?.differences.length && (
        <details className="mt-2 text-sm">
          <summary className="cursor-pointer font-semibold text-primary">{say("See the differences")}</summary>
          <table className="mt-2 w-full text-sm">
            <thead><tr className="text-xs text-muted-foreground"><th className="py-1.5 text-start font-medium">{say("Where")}</th><th className="py-1.5 text-start font-medium">{say("Contract")}</th><th className="py-1.5 text-end font-medium">{say("Shown here")}</th><th className="py-1.5 text-end font-medium">{say("Exchange")}</th></tr></thead>
            <tbody>{d.differences.map(x => <tr key={`${x.day}${x.symbol}${x.kind}`} className="border-t border-border/60"><td className="py-1.5">{x.day ? dayText(x.day) : say("All its trades together")}</td><td className="py-1.5"><bdi>{x.symbol}</bdi></td><td className="py-1.5 text-end"><Amount v={x.ours} /></td><td className="py-1.5 text-end"><Amount v={x.theirs} /></td></tr>)}</tbody>
          </table>
        </details>
      )}
    </section>
  );
}
