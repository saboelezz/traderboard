import { useState, type ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import { Amount, moneyTone } from "@/components/Amount";
import { hover } from "@/components/FollowTip";
import { TipBox, type TipLine } from "@/components/Tips";
import { feeText } from "@/components/TradeCost";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { withMinus } from "@/lib/currency";
import { say, percent } from "@/lib/say";
import type { FeeParts } from "@/lib/source";
import { cn } from "@/lib/utils";

/** Paid is red with a minus. An exchange can also pay a little back for an order that waited in its book: that is green. */
const Fee = ({ v }: { v: number }) => <bdi dir="ltr" className={cn("tabular-nums", moneyTone(-v))}>{withMinus(-v, feeText(Math.abs(v)))}</bdi>;
const LEAST = 0.00005;

/** What the names mean, in two or three words. */
const named = (name: string, about?: string) => <>{name}{about && <span className="ms-1.5 text-[11px] text-muted-foreground">{about}</span>}</>;

/** The lines of the box: each kind of fee with its share, and the whole. */
function linesOf(fees: number, parts: FeeParts | null | undefined, funding: number | null | undefined) {
  const there = ([, v]: readonly [unknown, number]) => Math.abs(v) >= LEAST;
  const only = !!parts && ![parts.taker, parts.maker, parts.rebate].some(v => Math.abs(v) >= LEAST);
  const kinds = !parts ? [] : ([
    [named(say("Taker fee"), say("filled at once")), parts.taker], [named(say("Maker fee"), say("waited in the order book")), parts.maker], [named(say("Maker rebate"), say("paid back to you")), parts.rebate],
    [only ? say("Trading fee") : say("Other trading fees"), parts.other], [say("Liquidation clearance fee"), parts.liquidation], [say("Not split"), parts.unknown ?? 0],
  ] as const).filter(there);
  // Shares mean something only when every part was paid.
  const shares = fees > LEAST && kinds.every(([, v]) => v >= 0);
  const lines: TipLine[] = [
    ...kinds.map(([name, v]) => ({ name, value: <><Fee v={v} />{shares && <bdi dir="ltr" className="ms-2 inline-block w-9 text-end font-normal text-muted-foreground">{percent(Math.round((v / fees) * 100))}</bdi>}</> })),
    { name: say("Total fees"), value: <><Fee v={fees} />{shares && kinds.length > 0 && <span className="ms-2 inline-block w-9" />}</>, strong: true },
  ];
  return { lines, funding: funding && Math.abs(funding) >= LEAST ? funding : null };
}

/** A trade's fees. A click opens what they are made of, by the names exchanges use: taker, maker, maker rebate, liquidation clearance. */
export function Fees({ fees, parts, funding, className, children }: { fees: number; parts: FeeParts | null | undefined; funding?: number | null; className?: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const { lines, funding: apart } = linesOf(fees, parts, funding);
  const box = (hint?: string) => (
    <TipBox title={say("What the fees are made of")} lines={lines} hint={hint}>
      {!parts && <p className="text-muted-foreground">{say("Only the whole fee is known here, not its parts.")}</p>}
      {apart != null && <p className="flex justify-between gap-4 border-t border-border pt-1"><span className="text-muted-foreground">{named(say("Funding fee"), say("between traders, counted apart"))}</span><Amount v={apart} /></p>}
    </TipBox>
  );
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button type="button" {...(open ? { "data-own-tip": "" } : hover(() => box(say("Click to keep it open"))))} onClick={e => e.stopPropagation()}
          className={cn("inline-flex items-center gap-0.5 rounded hover:underline", className)}>
          {children}<ChevronDown aria-hidden className={cn("h-3 w-3 shrink-0 text-muted-foreground transition-transform", open && "rotate-180")} />
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-max min-w-56 max-w-[22rem] px-3 py-2 text-start text-xs leading-relaxed" onClick={e => e.stopPropagation()}>{box()}</PopoverContent>
    </Popover>
  );
}
