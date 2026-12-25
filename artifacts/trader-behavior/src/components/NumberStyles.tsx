import { isCash } from "@/lib/currencies";
import { currencyInfo, NUMBER_STYLES, numberStyle, setNumberStyle, signOf, type NumberStyle } from "@/lib/currency";
import { say } from "@/lib/say";
import { cn } from "@/lib/utils";

/** The same amount in each style. */
const STYLES: Record<NumberStyle, [string, string]> = { short: ["Shortened", "1.2K"], full: ["In full", "1,235"], cents: ["With decimals", ""] };

/** How amounts are written on the whole site: three buttons, each showing the same amount its own way. */
export function NumberStyles({ small, className }: { small?: boolean; className?: string }) {
  const info = currencyInfo(), cash = isCash(info), sign = cash ? signOf(info) : "$", dec = cash ? info.dec : 2;
  const example = (k: NumberStyle) => STYLES[k][1] || (1234.56).toLocaleString("en-US", { minimumFractionDigits: dec });
  // The yen and a few others have no decimals.
  const styles = NUMBER_STYLES.filter(k => k !== "cents" || dec > 0);
  return (
    <div role="group" aria-label={say("How amounts are written")} className={cn("grid gap-2", styles.length === 3 ? "grid-cols-3" : "grid-cols-2", small && "gap-1.5", className)}>
      {styles.map(k => {
        const on = numberStyle() === k;
        return (
          <button key={k} type="button" aria-pressed={on} onClick={() => setNumberStyle(k)}
            className={cn("min-w-0 rounded-xl border px-2 text-center transition-colors", small ? "py-1.5" : "py-2.5", on ? "border-primary bg-primary/12" : "border-border hover:border-primary/50 hover:bg-primary/8")}>
            <bdi dir="ltr" className={cn("block whitespace-nowrap font-semibold tabular-nums", small ? "text-[11px]" : "text-sm")}>{sign}{"\u00a0"}{example(k)}</bdi>
            <span className={cn("block leading-tight text-muted-foreground", small ? "text-[10px]" : "text-xs")}>{say(STYLES[k][0])}</span>
          </button>
        );
      })}
    </div>
  );
}
