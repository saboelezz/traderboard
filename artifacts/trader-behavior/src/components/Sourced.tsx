import { createContext, useContext, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useLocation } from "wouter";
import { hover } from "@/components/FollowTip";
import { SourceTip, TopTradeTip } from "@/components/Tips";
import { topTrade, type MeasureKey, type SourceSpec, type Where } from "@/lib/source";
import { openSource, useSourcePref } from "@/lib/source-view";
import { loadTrades } from "@/lib/use-trades";
import { cn } from "@/lib/utils";

/** The dates and trades every number inside is about, unless it says otherwise. With no `from`, as for dates without a finished trade, nothing inside can be clicked. */
type Scope = { from: string; to: string; where?: Where; about?: string };
const ScopeContext = createContext<Scope | null>(null);
export const SourceScope = ({ from, to, where, about, children }: Scope & { children: ReactNode }) => <ScopeContext.Provider value={{ from, to, where, about }}>{children}</ScopeContext.Provider>;

/** A number that can be clicked to see where it comes from (components/SourcePanel.tsx). Settings can turn this off. */
export function Sourced({ name, m, from, to, where, about, tip, className, children }: {
  name: string; m: MeasureKey; from?: string; to?: string; where?: Where; about?: string; className?: string; children: ReactNode;
  /** What the hover box says, when that is not how the number is worked out. */
  tip?: (spec: SourceSpec) => ReactNode;
}) {
  const scope = useContext(ScopeContext), { on } = useSourcePref();
  const a = from ?? scope?.from, b = to ?? scope?.to;
  if (!on || !a || !b) return <>{children}</>;
  const spec: SourceSpec = { name, measure: m, from: a, to: b, where: { ...scope?.where, ...where }, about: about ?? scope?.about };
  return (
    <button type="button" aria-haspopup="dialog" {...hover(() => (tip ? tip(spec) : <SourceTip spec={spec} />))} data-source={m} className={cn("src", className)}
      onClick={e => { e.stopPropagation(); openSource(spec); }}>{children}</button>
  );
}

/** The biggest win or loss of the dates: the trade itself on hover, its page on a click. */
export function TopTrade({ way, from, to, where, className, children }: { way: "best" | "worst"; from?: string; to?: string; where?: Where; className?: string; children: ReactNode }) {
  const scope = useContext(ScopeContext), client = useQueryClient(), [, go] = useLocation();
  const a = from ?? scope?.from, b = to ?? scope?.to, all = { ...scope?.where, ...where };
  if (!a || !b) return <>{children}</>;
  const open = async () => { const t = topTrade(await loadTrades(client, a, b) ?? [], all, way); if (t) go(`/trade/${t.id}`); };
  return <button type="button" {...hover(() => <TopTradeTip way={way} from={a} to={b} where={all} />)} className={cn("src", className)} onClick={e => { e.stopPropagation(); void open(); }}>{children}</button>;
}
