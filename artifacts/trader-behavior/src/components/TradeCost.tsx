import { useState } from "react";
import { Receipt } from "lucide-react";
import { hover } from "@/components/FollowTip";
import { TipBox } from "@/components/Tips";
import { amt, moneyDec } from "@/lib/currency";
import { sizeText } from "@/lib/forex";
import { say, when, percent } from "@/lib/say";
import type { Cost, Part, Sum } from "@/lib/trade-parts";
import { cards, fold } from "@/lib/cards";
import { cn } from "@/lib/utils";

/** A fee is often a few cents, so it is never rounded to whole money. */
export const feeText = (v: number) => amt(v, Math.max(moneyDec(), v > 0 && v < 0.1 ? 4 : 2));
const count = (v: number) => v.toLocaleString("en-US", { maximumSignificantDigits: 7 });
/** The fee's name, under its amount. */
const KIND = { taker: () => say("Taker"), maker: () => say("Maker"), rebate: () => say("Maker rebate"), both: () => say("Maker and taker") };
const Ltr = ({ children }: { children: React.ReactNode }) => <bdi dir="ltr" className="tabular-nums">{children}</bdi>;
/** Money the exchange paid back is green. */
const Paid = ({ v }: { v: number }) => <bdi dir="ltr" className={cn("tabular-nums", v < 0 && "text-emerald-600 dark:text-emerald-400")}>{feeText(Math.abs(v))}</bdi>;
/** A long list opens in full on a click. */
const FIRST = 12;

/** Every opening and closing of a trade with its amount and fee, and what they come to together. `rate` turns dollars into the display currency. */
export default function TradeCost({ cost, rate, fees, known, lots }: { cost: Cost; rate: number; fees: number; known: boolean; lots?: number | null }) {
  const [all, setAll] = useState(false);
  // A MetaTrader trade has no single orders: it opens and closes with all its lots.
  const size = (n: number) => (lots ? sizeText(n, lots) : count(n));
  const { parts, opening, closing } = cost, shown = all ? parts : parts.slice(0, FIRST);
  const tip = (p: Part) => (
    <TipBox title={say(p.opens ? "Opening" : "Closing")} sub={when(p.at, { dateStyle: "medium", timeStyle: "medium" })} lines={[
      { name: say("Size"), value: <Ltr>{size(p.quantity)}</Ltr> }, { name: say("Price"), value: <Ltr>{count(p.price * rate)}</Ltr> }, { name: say("Amount"), value: <Ltr>{amt(p.amount * rate)}</Ltr>, strong: true },
      p.fee != null && { name: say("Fee"), value: <Paid v={p.fee * rate} />, strong: true }, p.kind && { name: say("Order type"), value: KIND[p.kind]() }, p.fee != null && p.amount > 0 && { name: say("Fee out of the amount"), value: <Ltr>{percent(((p.fee / p.amount) * 100).toFixed(3))}</Ltr> },
      p.fills > 1 && { name: say("Filled in parts"), value: <Ltr>{p.fills}</Ltr> }]} />
  );
  const together = (label: string, s: Sum | null) => s && s.n > 1 && (
    <tr className="border-t border-border/50">
      <td colSpan={2} className="px-4 py-1.5 font-medium">{label}</td><td className="px-2 text-end"><Ltr>{size(s.quantity)}</Ltr></td><td className="px-2 text-end"><Ltr>{count(s.price * rate)}</Ltr></td>
      <td className="px-2 text-end font-semibold"><Ltr>{amt(s.amount * rate)}</Ltr></td><td className="px-4 text-end font-semibold">{s.fee == null ? "–" : <Paid v={s.fee * rate} />}</td>
    </tr>
  );
  const alone = (label: string, v: number, strong = false) => (
    <tr className={cn("border-t border-border/50", strong && "border-border bg-muted/50 font-semibold")}>
      <td colSpan={5} className="px-4 py-1.5 font-medium">{label}</td><td className={cn("card-net px-4 text-end font-semibold", strong && v > 0 && "text-red-600 dark:text-red-400")}><Ltr>{feeText(v)}</Ltr></td>
    </tr>
  );
  return (
    <section ref={fold} className="fold overflow-x-auto rounded-xl border border-border bg-card">
      <h2 className="flex items-center gap-1.5 px-4 pt-3 text-sm font-semibold max-md:pb-3"><Receipt className="h-4 w-4 text-primary" />{say("Cost of each opening and closing")}</h2>
      <table ref={cards} className="cards mt-2 w-full text-sm">
        <thead><tr className="border-b border-border text-[11px] uppercase tracking-wide text-muted-foreground">
          <th className="px-4 py-1.5 text-start font-medium">{say("Time")}</th><th className="px-2 text-start font-medium">{say("Side")}</th><th className="px-2 text-end font-medium">{say("Size")}</th>
          <th className="px-2 text-end font-medium">{say("Price")}</th><th className="px-2 text-end font-medium">{say("Amount")}</th><th className="px-4 text-end font-medium">{say("Fee")}</th>
        </tr></thead>
        <tbody>
          {shown.map((p, i) => (
            <tr key={i} className="border-b border-border/50 last:border-0" {...hover(() => tip(p))}>
              <td className="px-4 py-1.5 text-muted-foreground">{when(p.at, { dateStyle: "medium", timeStyle: "short" })}</td>
              <td className="px-2"><span className="font-medium">{say(p.opens ? "Opening" : "Closing")}</span> <span className={cn("text-xs", p.side === "buy" ? "text-emerald-600 dark:text-emerald-400" : "text-red-600 dark:text-red-400")}>{say(p.side === "buy" ? "Buy" : "Sell")}</span></td>
              <td className="px-2 text-end"><Ltr>{size(p.quantity)}</Ltr></td><td className="px-2 text-end"><Ltr>{count(p.price * rate)}</Ltr></td>
              <td className="px-2 text-end font-semibold"><Ltr>{amt(p.amount * rate)}</Ltr></td><td className="px-4 text-end">{p.fee == null ? "–" : <><Paid v={p.fee * rate} />{p.kind && <span className="block text-[11px] leading-tight text-muted-foreground">{KIND[p.kind]()}</span>}</>}</td>
            </tr>
          ))}
          {parts.length > shown.length && <tr><td colSpan={6} className="px-4 py-1.5"><button type="button" onClick={() => setAll(true)} className="text-sm font-medium text-primary hover:underline">{say("Show all {n}", { n: parts.length })}</button></td></tr>}
        </tbody>
        <tfoot className="border-t border-border">
          {together(say("All openings ({n})", { n: opening?.n ?? 0 }), opening)}
          {together(say("All closings ({n})", { n: closing?.n ?? 0 }), closing)}
          {cost.liquidation > 0 && alone(say("Liquidation clearance fee"), cost.liquidation * rate)}
          {cost.other > 0 && alone(say("Other fees"), cost.other * rate)}
          {alone(say("Total fees"), fees, true)}
        </tfoot>
      </table>
      {(cost.shared || !known) && <p className="px-4 py-2 text-xs text-muted-foreground">{!known ? say("The single orders of this trade are not known, so only the fee of the whole trade is shown.") : say("Part of these orders belongs to another trade. Only this trade's share is shown.")}</p>}
    </section>
  );
}
