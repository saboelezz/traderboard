import { useEffect } from "react";
import { Eye } from "lucide-react";
import { useLocation } from "wouter";
import { Show } from "@clerk/react";
import { SignedOut } from "@/components/SignedOut";
import { ViewSwitch } from "@/components/layout/ViewSwitch";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { EXAMPLE_LOCKED, enterExample, exampleKind, leaveExample } from "@/lib/example";
import { say } from "@/lib/say";
import { cn } from "@/lib/utils";

/** Opens an example account from a page of the customer's own empty account. */
export const SeeExample = () => (
  <>
    <Button size="sm" variant="outline" onClick={() => enterExample()}>{say("See the crypto example")}</Button>
    <Button size="sm" variant="outline" onClick={() => enterExample("mt")}>{say("See the MetaTrader example")}</Button>
    <Button size="sm" variant="outline" onClick={() => enterExample("both")}>{say("Both in one")}</Button>
  </>
);

/** The next step for whoever is looking: their own trades, or an account to put them in. */
export function OwnTrades() {
  return (
    <>
      <Show when="signed-in"><Button size="sm" onClick={() => leaveExample("/import")}>{say("Use my own trades")}</Button></Show>
      <SignedOut><Button size="sm" onClick={() => leaveExample("/sign-up")}>{say("Join the list")}</Button></SignedOut>
    </>
  );
}

/** Above every page of the example account, so its numbers are never taken for real ones. Dark like the first page (.dark), so the button to join is the gold one here too. */
export function ExampleBar() {
  // On a phone the whole sentence stands on the first page only: it would take a quarter of every other one.
  const { toast } = useToast(), home = useLocation()[0] === "/";
  useEffect(() => {
    const locked = () => { toast({ title: say("This is the example account, so nothing was saved.") }); };
    window.addEventListener(EXAMPLE_LOCKED, locked);
    return () => window.removeEventListener(EXAMPLE_LOCKED, locked);
  }, [toast]);
  return (
    <div role="status" className="dark mb-6 flex flex-wrap items-center gap-x-4 gap-y-3 max-md:mb-4 max-md:gap-2 rounded-xl bg-brand px-4 py-3 text-sm text-white dark:border dark:border-white/20">
      <p className={cn("flex min-w-0 flex-1 basis-56 items-start gap-2.5", home ? "max-md:basis-full" : "max-md:min-w-max max-md:basis-0")}><Eye className="mt-0.5 h-4 w-4 shrink-0" aria-hidden /><span><strong className="font-semibold">{exampleKind === "mt" ? say("MetaTrader example.") : exampleKind === "both" ? say("Crypto and forex on one board.") : say("Example account.")}</strong> <span className={cn(!home && "max-md:sr-only")}>{exampleKind === "mt" ? say("These currency and gold trades are invented, and read from a MetaTrader report the way yours would be. Look around freely, nothing here can be changed.") : exampleKind === "both" ? say("An invented trader with coins on two exchanges, and currencies and gold on MetaTrader. Look around freely, nothing here can be changed.") : say("These trades, payments and balances are invented. Look around freely, nothing here can be changed.")}</span></span></p>
      <div className={cn("flex flex-wrap items-center gap-2", "max-md:[&_button]:px-3 max-md:[&_button]:text-xs", !home && "max-md:contents max-md:[&_button]:order-1 max-md:[&>button:last-child]:order-none")}>
        <OwnTrades />
        {exampleKind !== "1" && <Button size="sm" variant="outline" className="btn-clear" onClick={() => enterExample()}>{say("Crypto example")}</Button>}
        {exampleKind !== "mt" && <Button size="sm" variant="outline" className="btn-clear" onClick={() => enterExample("mt")}>{say("Forex example")}</Button>}
        {exampleKind !== "both" && <Button size="sm" variant="outline" className="btn-clear" onClick={() => enterExample("both")}>{say("Both in one")}</Button>}
        <button type="button" onClick={() => leaveExample()} className="min-h-8 rounded-full px-3 text-sm font-medium text-white/85 underline underline-offset-4 hover:text-white hover:no-underline">{say("Leave the example")}</button>
      </div>
    </div>
  );
}

/** In place of pages that only make sense with an account of your own (import, settings, daily note). */
export function OwnAccountOnly() {
  return (
    <div className="mx-auto max-w-md space-y-4 rounded-xl border border-border bg-card p-6 text-center">
      <h1 className="text-xl font-bold">{say("This page needs your own account")}</h1>
      <p className="text-sm text-muted-foreground">{say("Here you would add your trades and choose your settings. The example has neither.")}</p>
      <div className="flex justify-center"><OwnTrades /></div>
    </div>
  );
}

/** Settings in the example: the one choice that needs no account. */
export function ExampleSettings() {
  return (
    <div className="mx-auto max-w-md space-y-5 rounded-xl border border-border bg-card p-6 text-center">
      <h1 className="text-xl font-bold">{say("Settings")}</h1>
      <div className="space-y-3">
        <h2 className="font-semibold">{say("How much to show")}</h2>
        <p className="text-sm text-muted-foreground">{say("Lite shows the main things in plain words. Advanced shows every page, number and filter. Both use the same numbers.")}</p>
        <div className="flex justify-center"><ViewSwitch /></div>
      </div>
      <p className="border-t border-border pt-5 text-sm text-muted-foreground">{say("Every other setting comes with your own account.")}</p>
      <div className="flex justify-center"><OwnTrades /></div>
    </div>
  );
}
