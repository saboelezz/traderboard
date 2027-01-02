import { Fragment, type ReactNode } from "react";
import { scaleAmt, scaleSum, tinted, tintedWhole, LEAST } from "@/lib/currency";
import { cn } from "@/lib/utils";

/** Money in two colours: green for money in, red for money out. The red has a minus, so nobody has to see the colour to read it. */
export const GAIN = "text-emerald-600 dark:text-emerald-400";
export const OUT = "text-red-600 dark:text-red-400";
export const moneyTone = (n: number) => (Math.abs(n) < LEAST && n !== 0 ? "" : n > 0 ? GAIN : n < 0 ? OUT : "");

/** `said`: the words beside it already say it is a loss ("lost $ 21"), so it needs no minus. `whole`: a main number, never shortened to K. */
export const Amount = ({ v, said, whole, className }: { v: number; said?: boolean; whole?: boolean; className?: string }) =>
  <bdi dir="ltr" className={cn("tabular-nums", moneyTone(v), className)}>{(whole ? tintedWhole : tinted)(said ? Math.abs(v) : v)}</bdi>;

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

/**
 * Finds the losses in a sentence and shows them red: "−$ 21", an amount marked by lostAmt(), and in the written examples "($ 21)", which gets its minus here.
 * In Arabic an amount stands between two invisible marks that keep it left to right; behind it may follow the exact amount for the hover.
 */
const SUM = "(?:[^\\s\\d()\\u2066\\u2069\\u2212]{1,3}\\s?\\d(?:[\\d.,]*\\d)?[KMB]?|\\d(?:[\\d.,]*\\d)?\\s(?:oz|g)\\b)", TAIL = "\\u2069?(?:\\u2063[\\u200b\\u200c]+\\u2063)?\\u2069?";
const LOSSES = new RegExp(`((?:\\u2064\\u2066*|\\u2066*\\u2212\\u2060?)${SUM}${TAIL}|\\(\\$\\s?\\d(?:[\\d.,]*\\d)?[KMB]?\\))`, "g");
export function Tint({ text }: { text: string }) {
  const parts = text.split(LOSSES);
  if (parts.length === 1) return <>{text}</>;
  // split() puts each matched amount at the odd places.
  return <>{parts.map((p, i) => i % 2 ? <bdi key={i} dir="ltr" className={cn("font-medium", OUT)}>{p.replace(/[\u2064\u2066\u2069]/g, "").replace(/^\((.*)\)$/, "\u2212\u2060$1")}</bdi> : <Fragment key={i}>{p}</Fragment>)}</>;
}
