import { Check } from "lucide-react";
import { say } from "@/lib/say";
import { cn } from "@/lib/utils";

/** US dollars a month. Nothing is charged and nothing is locked yet: payments are not built, and everything is open during the beta. */
export const PRICES = ["$9", "$19", "$39"] as const;

/** Three plans for three kinds of traders, on the landing page and on Plans. The outer two take the colours of the page they stand on. */
export function PlanCards({ className }: { className?: string }) {
  const plans = [
    { name: say("Starter"), who: say("For new traders"), aim: say("Learn from every trade"), has: [
      say("One exchange, or your MetaTrader reports"),
      say("Your result after fees, and a calendar of every day"),
      say("Your habits, and what each one cost you"),
      say("A short daily check-in on mood and sleep"),
    ] },
    { name: say("Active"), who: say("For active traders"), aim: say("Keep to your own plan"), has: [
      say("Three exchanges, kept up to date by themselves"),
      say("Your strategy with kind reminders, and tests of your own rules"),
      say("Every trade with its chart, best point and worst point"),
      say("Phone alerts about your own habits"),
    ] },
    { name: say("Pro"), who: say("For full-time traders"), aim: say("Run your trading like a business"), has: [
      say("Every exchange we support, side by side"),
      say("P&L and cash flow statements, with your own costs"),
      say("Reports you build yourself, for Excel or print"),
      say("Your whole history, however old"),
    ] },
  ];
  return (
    <div className={className}>
      <ul className="grid gap-5 lg:grid-cols-3">
        {plans.map((p, i) => (
          <li key={i} className={cn("flex flex-col rounded-2xl border p-6 xl:p-8", i === 1 ? "dark border-primary bg-brand text-white" : "border-current/20")}>
            <h3 className="font-name text-2xl font-bold">{p.name}</h3>
            <p className="mt-1 text-sm opacity-80">{p.who}</p>
            <p className="mt-5 flex items-baseline gap-2"><bdi dir="ltr" className="font-name text-6xl font-bold leading-none">{PRICES[i]}</bdi><span className="opacity-80">{say("a month")}</span></p>
            <p className="mt-5 font-semibold">{p.aim}</p>
            {i > 0 && <p className="mt-3 text-sm opacity-80">{say("Everything in {plan}, and:", { plan: plans[i - 1].name })}</p>}
            <ul className="mt-3 space-y-2.5 text-sm leading-relaxed">
              {p.has.map(line => <li key={line} className="flex gap-2.5"><Check className="mt-1 h-4 w-4 shrink-0 text-emerald-500" aria-hidden />{line}</li>)}
            </ul>
          </li>
        ))}
      </ul>
      <p className="mt-5 text-sm opacity-80">{say("In every plan: your own currency, eight languages, read-only connections, and your data deleted whenever you ask.")} {say("Prices are in US dollars.")}</p>
    </div>
  );
}
