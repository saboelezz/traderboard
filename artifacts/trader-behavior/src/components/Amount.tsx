import { Fragment, type ReactNode } from "react";
import { LOSS, scaleAmt, scaleSum, tinted, LEAST } from "@/lib/currency";
import { cn } from "@/lib/utils";

/**
 * Money in two colours: green for money in, red for money out, with no brackets, minus or plus.
 * Text that can't be coloured keeps brackets on losses (signedAmt), so a loss is never mistaken for a gain.
 */
export const GAIN = "text-emerald-600 dark:text-emerald-400";
export const OUT = "text-red-600 dark:text-red-400";
export const moneyTone = (n: number) => (Math.abs(n) < LEAST && n !== 0 ? "" : n > 0 ? GAIN : n < 0 ? OUT : "");

export const Amount = ({ v, className }: { v: number; className?: string }) =>
  <bdi dir="ltr" className={cn("tabular-nums", moneyTone(v), className)}>{tinted(v)}</bdi>;

/** For a chart's hover box: the coloured amount. */
export const tipMoney = (v: number): ReactNode => <Amount v={v} className="font-semibold" />;

/** Money labels on a chart's side axis: <YAxis tick={<MoneyTick />} />. The chart fills in x, y and payload. */
export function MoneyTick({ x, y, payload, size = 10, neutral }: { x?: number; y?: number; payload?: { value: number }; size?: number; neutral?: boolean }) {
  const v = payload?.value ?? 0;
  return (
    <text x={x} y={y} dy="0.355em" textAnchor="end" fontSize={size} stroke="none"
      fill={!neutral && v > 0 ? "var(--up-500)" : v < 0 ? "var(--down-500)" : "hsl(var(--muted-foreground))"}>{neutral ? scaleSum(Math.abs(v)) : scaleAmt(v)}</text>
  );
}

/** Finds bracketed money such as "($ 21)" or "(12.4 g)" in a sentence and shows it red without the brackets. */
// In Arabic an amount stands between two invisible marks that keep it left to right.
const LOSSES = /\((\u2066?(?:(?:R\$|[$€₺₿Ξ\u20c1\u20c3])\s?[\d.,]+[KMB]?|[\d.,]+[KMB]?\s(?:oz|g))\u2069?(?:\u2063[\u200b\u200c]+\u2063)?\u2069?)\)/g;
export function Tint({ text }: { text: string }) {
  const parts = text.split(LOSSES);
  if (parts.length === 1) return <>{text}</>;
  // split() puts each matched amount at the odd places.
  return <>{parts.map((p, i) => i % 2 ? <bdi key={i} dir="ltr" className={cn("font-medium", OUT)}>{LOSS + p}</bdi> : <Fragment key={i}>{p}</Fragment>)}</>;
}
