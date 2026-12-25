import type { ReactNode } from "react";
import { Link } from "wouter";
import { ArrowRight, BookOpen } from "lucide-react";
import { moneyTone } from "@/components/Amount";
import { Fill } from "@/components/Fill";
import { hover } from "@/components/FollowTip";
import { TipBox } from "@/components/Tips";
import { tinted } from "@/lib/currency";
import { say, percent } from "@/lib/say";
import { cn } from "@/lib/utils";

/**
 * What liquidations cost and what came before them, among the habits of the Behavior page (BehaviorEvidence.tsx).
 * Numbers: `liquidations` of GET /api/tba/behavior (api-python/traderboard/behavior.py).
 */
type SignId = "after_liquidation" | "quick_after_loss" | "bigger_after_loss" | "late_night" | "busy_days";
export interface Liquidations {
  trades: number; net: number; others: number; othersNet: number; comparable: boolean;
  signs: { id: SignId; trades: number; share: number; others: number; otherShare: number }[];
}
const SIGN: Record<SignId, () => string> = {
  after_liquidation: () => say("Opened within a day after another liquidation"),
  quick_after_loss: () => say("Opened within 30 minutes after a loss"),
  bigger_after_loss: () => say("Much bigger than usual, within a day after a loss"),
  late_night: () => say("Opened between midnight and 6 am"),
  busy_days: () => say("Opened on an unusually busy day"),
};
const M = ({ v }: { v: number }) => <bdi dir="ltr" className={cn("tabular-nums", moneyTone(v))}>{tinted(v)}</bdi>;
const count = (n: number) => n.toLocaleString("en-US");

function Share({ label, v, strong }: { label: string; v: number; strong?: boolean }) {
  const pct = Math.round(v * 100);
  return (
    <div className="flex items-center gap-2 text-xs">
      <span className="w-24 shrink-0 text-muted-foreground">{label}</span>
      <span className="h-1.5 flex-1 rounded-full bg-muted"><span className={cn("block h-full rounded-full", strong ? "bg-primary" : "bg-muted-foreground/50")} style={{ width: `${v ? Math.max(1.5, pct) : 0}%` }} /></span>
      <span className="w-9 text-end font-semibold tabular-nums">{percent(pct)}</span>
    </div>
  );
}

export function LiquidationDetail({ data, range }: { data: Liquidations; range: string }) {
  return (
    <>
      <p className="text-sm">
        <Fill text={say("Liquidated trades: {n}, with a result of {a}. Your other {m} trades: {b}.")}
          parts={{ n: count(data.trades), a: <M v={data.net} />, m: count(data.others), b: <M v={data.othersNet} /> }} />
      </p>
      {!data.comparable ? (
        <p className="text-xs text-muted-foreground">{say("Too few to look for a pattern yet. At least 5 on each side are needed.")}</p>
      ) : data.signs.length === 0 ? (
        <p className="text-sm text-muted-foreground">{say("Nothing we check before a trade was clearly more common before these than before your other trades.")}</p>
      ) : (
        <>
          <h4 className="text-xs font-semibold text-muted-foreground">{say("More common before a liquidation")}</h4>
          <div className="space-y-3">
            {data.signs.map(s => (
              <div key={s.id} className="space-y-1" {...hover(() => <TipBox title={SIGN[s.id]()} lines={[{ name: say("Liquidated"), value: say("{a} of {b}", { a: count(s.trades), b: count(data.trades) }) }, { name: say("Other trades"), value: say("{a} of {b}", { a: count(s.others), b: count(data.others) }) }]} />)}>
                <p className="text-sm">{SIGN[s.id]()}</p>
                <Share label={say("Liquidated")} v={s.share} strong />
                <Share label={say("Other trades")} v={s.otherShare} />
              </div>
            ))}
          </div>
          <p className="text-xs text-muted-foreground">{say("This shows what came before these trades. It does not prove what caused the liquidation.")}</p>
        </>
      )}
      <p className="border-s-2 border-primary ps-3 text-sm leading-relaxed">{say("Decide where you will get out before you open a trade, so that you close it and not the exchange.")}</p>
      <Link href={`/trades?${range}&result=liquidated&sort=net.asc`} className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline">{say("See the liquidated trades")}<ArrowRight aria-hidden className="h-3 w-3 rtl:rotate-180" /></Link>
      <details className="text-xs">
        <summary className="cursor-pointer list-none text-primary hover:underline select-none">{say("Why this matters")}</summary>
        <p className="pt-1.5 leading-relaxed text-muted-foreground">{say("When leverage for retail traders was limited, they lost less, mainly because they traded less.")}</p>
        <p className="flex items-center gap-2 pt-1 text-muted-foreground"><BookOpen aria-hidden className="h-3.5 w-3.5" />
          <a href={`https://scholar.google.com/scholar?q=${encodeURIComponent('"Should retail investors\' leverage be limited?"')}`} target="_blank" rel="noreferrer" className="underline hover:text-foreground" dir="ltr">Heimer & Simsek 2019</a></p>
      </details>
    </>
  );
}
