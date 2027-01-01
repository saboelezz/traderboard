import { ArrowRight, BellOff, ChevronDown, ShieldCheck, Trash2, Users } from "lucide-react";
import { focus, Lines } from "@/components/Front";
import { PRICES } from "@/components/PlanCards";
import { linkTo } from "@/lib/address";
import { canWrite } from "@/lib/runtime-config";
import { say } from "@/lib/say";
import { cn } from "@/lib/utils";

/** How your trades are kept. On the landing page and on "What you get". */
export const Trust = () => (
  <Lines title={say("Your trades stay yours")} lines={[
    [ShieldCheck, say("Connections are read-only. We refuse any key that can withdraw money.")],
    [Users, say("No other user can see your trades.")],
    [Trash2, say("Delete your account and all your data at any time.")],
    [BellOff, say("No trading signals, and no advice to buy or sell.")],
  ]} />
);

/** What people ask before they join, and the way to ask something else. On the same two pages. */
export function Questions({ className }: { className?: string }) {
  // Kept left to right, or Arabic would show 9$.
  const [a, b, c] = PRICES.map(p => `\u2066${p}\u2069`);
  const faq = [
    [say("Will it tell me what to buy?"), say("No. TraderBoard looks only at the trades you have already made. It never gives signals or advice.")],
    [say("Is it only for crypto?"), say("No. It also reads MetaTrader 4 and 5 reports, with forex, gold and indices, and you can add any trade by hand.")],
    [say("How many trades do I need?"), say("Your results show from the very first trade. Habits take more trades to see clearly, and TraderBoard tells you when there aren’t enough yet.")],
    [say("Do I have to connect my exchange?"), say("No. You can upload a file instead. If you do connect, use a read-only key. We never ask for your exchange password.")],
    [say("How do I get in?"), say("Join the list, and we’ll email you when your place is ready. With an invite code from a member you come straight in.")],
    [say("What does it cost?"), say("It’s free during the beta. After that you choose a plan: {a}, {b} or {c} a month, in US dollars.", { a, b, c })],
  ];
  return (
    <div className={className}>
      <div className="divide-y divide-neutral-300 border-y border-neutral-300 dark:divide-border dark:border-border">
        {faq.map(([q, a]) => (
          <details key={q} className="group">
            <summary className={cn("flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 rounded py-4 text-lg font-semibold [&::-webkit-details-marker]:hidden", focus)}>{q}<ChevronDown className="h-5 w-5 shrink-0 transition-transform group-open:rotate-180" aria-hidden /></summary>
            <p className="max-w-[65ch] pb-5 leading-relaxed text-neutral-700 dark:text-muted-foreground">{a}</p>
          </details>
        ))}
      </div>
      {canWrite && <a href={linkTo("/contact")} className={cn("mt-4 inline-flex min-h-11 items-center gap-2 rounded font-semibold underline underline-offset-4 hover:no-underline", focus)}>{say("Contact us")}<ArrowRight className="h-4 w-4 rtl:-scale-x-100" aria-hidden /></a>}
    </div>
  );
}
