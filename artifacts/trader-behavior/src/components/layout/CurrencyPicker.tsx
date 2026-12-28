import { Check, Settings2 } from "lucide-react";
import { Link } from "wouter";
import { NumberStyles } from "@/components/NumberStyles";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { currencyOf, isCash, type CurCode, type Currency } from "@/lib/currencies";
import { currencyInfo, displayCurrency, setDisplayCurrency, signOf } from "@/lib/currency";
import { useMainCurrencies } from "@/lib/main-currencies";
import { useI18n } from "@/lib/i18n";
import { say } from "@/lib/say";
import { cn } from "@/lib/utils";

/** A currency's sign in a circle; longer ones, such as CHF, are written smaller. */
export function CurrencySign({ c, on, big }: { c: Currency; on?: boolean; big?: boolean }) {
  const long = signOf(c).length > 2;
  return (
    <bdi dir="ltr" className={cn("grid shrink-0 place-items-center rounded-full font-bold", big ? "h-9 w-9" : "h-7 w-7", long ? (big ? "text-[11px]" : "text-[9px]") : big ? "text-base" : "text-sm",
      on ? "bg-primary text-primary-foreground" : "bg-primary/12 text-primary")}>{signOf(c)}</bdi>
  );
}
/** The code beside a name, where it says something the sign doesn't. */
export const codeOf = (c: Currency): string => (c.unit || c.name === c.code ? "" : c.code);

/** The three main ones, and the one in use when it is another. */
function useShort(): Currency[] {
  const main = useMainCurrencies(), now = displayCurrency();
  return (main.includes(now) ? main : [...main, now]).map(code => currencyOf(code)!);
}

/** For the first steps of a new account. */
export function CurrencyButtons() {
  const now = displayCurrency();
  return (
    <div className="space-y-1.5">
      <p className="text-sm font-medium">{say("Which currency would you like to see your results in?")}</p>
      <div role="group" aria-label={say("Display currency")} className="flex flex-wrap items-center gap-2">
        {useShort().map(c => (
          <button key={c.code} type="button" aria-pressed={c.code === now} onClick={() => setDisplayCurrency(c.code as CurCode)}
            className={cn("flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-sm transition-colors",
              c.code === now ? "border-primary bg-primary/10 font-medium text-foreground" : "border-border text-muted-foreground hover:text-foreground")}>
            <bdi dir="ltr" className="font-bold text-primary">{signOf(c)}</bdi>{say(c.name)}
          </button>
        ))}
        <Link href="/settings#money" className="px-1 text-sm text-primary hover:underline">{say("More currencies")}</Link>
      </div>
      <p className="text-xs text-muted-foreground">{say("You can change it at any time at the top of the page.")}</p>
    </div>
  );
}

/** Top-bar menu: the currency every page shows money in. Saved for next time; the page reloads in the new currency. */
export function CurrencyPicker() {
  const cur = currencyInfo(), sign = signOf(cur), { dir } = useI18n();
  return (
    <DropdownMenu dir={dir}>
      <DropdownMenuTrigger asChild>
        <button title={say("Display currency")} aria-label={`${say("Display currency")}: ${say(cur.name)}`}
          className="flex items-center gap-1.5 h-8 max-md:h-10 px-2.5 rounded-full text-xs font-semibold text-muted-foreground hover:bg-muted hover:text-foreground transition-colors">
          {sign !== cur.code && <bdi dir="ltr" className="text-sm font-bold text-foreground">{sign}</bdi>}{cur.unit ? say("Gold") : cur.code}
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64">
        <DropdownMenuLabel className="text-xs">{say("Show amounts in")}</DropdownMenuLabel>
        {useShort().map(c => (
          <DropdownMenuItem key={c.code} onSelect={() => setDisplayCurrency(c.code as CurCode)} className="gap-2">
            <CurrencySign c={c} on={c.code === cur.code} />
            <span className="text-sm flex-1">{say(c.name)}</span>
            <span className="text-[11px] text-muted-foreground">{codeOf(c)}</span>
            {c.code === cur.code && <Check className="h-3.5 w-3.5 text-primary" />}
          </DropdownMenuItem>
        ))}
        <DropdownMenuItem asChild>
          <Link href="/settings#money" className="gap-2 text-sm font-medium text-primary"><span className="grid h-7 w-7 place-items-center"><Settings2 aria-hidden className="h-4 w-4" /></span>{say("More currencies")}</Link>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        {isCash(cur) && <div className="px-2 pb-2"><p className="pb-1.5 text-xs font-semibold">{say("How amounts are written")}</p><NumberStyles small /></div>}
        <p className="px-2 pb-1.5 text-[11px] leading-snug text-muted-foreground">{say("Finished trades use the rate of the day they closed. Open Trades uses today's rate.")}</p>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
