import { useState } from "react";
import { BellRing, Check, CircleAlert } from "lucide-react";
import { LogoMark } from "@/components/Logo";
import { Slider } from "@/components/ui/slider";
import { holdText, RULES, ruleText, STRATEGIES, type RuleId, type StrategyId } from "@/lib/strategies";
import { say } from "@/lib/say";
import { cn } from "@/lib/utils";

/** Hours a trade can be open for on the slider, from five minutes to two years. */
const HOURS = [1 / 12, 0.25, 0.5, 1, 2, 4, 8, 12, 18, 30, 48, 72, 120, 168, 240, 336, 504, 720, 1440, 2160, 4320, 8760, 17520];

/**
 * For the landing page: one open trade, set against the strategy the visitor picks. The rules and the words of the reminder
 * are the ones customers get (lib/strategies.ts, api-python/traderboard/plan.py).
 */
export function TryStrategy() {
  const [id, setId] = useState<StrategyId>("day"), [time, setTime] = useState(HOURS.indexOf(30)), [move, setMove] = useState(-1.5);
  const { rules } = STRATEGIES.find(s => s.id === id)!, hours = HOURS[time], against = Math.max(0, -move);
  const past: Partial<Record<RuleId, string>> = {
    ...(rules.max_loss && against > rules.max_loss && { max_loss: say("{symbol} has moved {now}% against you. Your own limit is {limit}%.", { symbol: "BTCUSDT", now: against, limit: rules.max_loss }) }),
    ...(rules.max_hold && hours > rules.max_hold && { max_hold: say("{symbol}: open for {now}. Your plan is up to {limit}.", { symbol: "BTCUSDT", now: holdText(hours), limit: holdText(rules.max_hold) }) }),
  };
  const went = move < 0 ? say("{n}% against you", { n: against }) : say("{n}% your way", { n: move });
  const reminder = past.max_loss ?? past.max_hold;
  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-10">
      <div role="radiogroup" aria-label={say("Strategies")} className="self-start">
        {STRATEGIES.filter(s => s.id !== "own").map(s => (
          <button key={s.id} type="button" role="radio" aria-checked={s.id === id} onClick={() => setId(s.id)} className={cn("flex min-h-[3.9rem] w-full items-center justify-between gap-4 rounded-xl px-4 text-start transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand", s.id === id ? "bg-brand text-white" : "hover:bg-brand/[.07]")}>
            <span className="font-name text-xl font-bold sm:text-2xl">{say(s.name)}</span>
            <span className={cn("shrink-0 text-sm", s.id === id ? "text-white/75" : "text-neutral-600")}>{say(s.time)}</span>
          </button>
        ))}
      </div>

      <div className="flex flex-col overflow-hidden rounded-3xl bg-white shadow-[0_30px_60px_-40px_rgb(21_41_79/.55)]">
        <div className="space-y-7 p-6 sm:p-8">
          <p className="text-xl font-semibold">{say("You bought Bitcoin. Move the trade and see.")}</p>
          <div>
            <span className="flex justify-between gap-4"><span className="text-neutral-600">{say("Open for")}</span><b className="tabular-nums">{holdText(hours)}</b></span>
            <Slider label={say("Open for")} valueText={holdText(hours)} className="mt-3 py-2" min={0} max={HOURS.length - 1} step={1} value={[time]} onValueChange={([v]) => setTime(v)} />
          </div>
          <div>
            <span className="flex justify-between gap-4"><span className="text-neutral-600">{say("The price went")}</span><b className={cn("tabular-nums", move < 0 ? "text-red-600" : move > 0 && "text-emerald-600")}>{went}</b></span>
            <Slider label={say("The price went")} valueText={went} className="mt-3 py-2" min={-20} max={20} step={0.5} value={[move]} onValueChange={([v]) => setMove(v)} />
          </div>
          <ul className="space-y-2.5 border-t border-neutral-200 pt-6">
            {RULES.filter(r => rules[r.id] !== undefined).map(r => (
              <li key={r.id} className={cn("flex items-start gap-3", past[r.id] ? "font-semibold text-amber-800" : "text-neutral-700")}>
                {past[r.id] ? <CircleAlert className="mt-1 h-4 w-4 shrink-0" aria-label={say("Past your plan")} /> : <Check className="mt-1 h-4 w-4 shrink-0 text-emerald-600" aria-hidden />}
                {ruleText(r.id, rules[r.id]!)}
              </li>
            ))}
          </ul>
        </div>
        <div aria-live="polite" className={cn("mt-auto flex min-h-28 items-center gap-4 p-6 transition-colors duration-300 sm:px-8", reminder ? "bg-brand text-white" : "bg-emerald-600/10")}>
          {reminder ? <LogoMark size={44} /> : <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-emerald-600 text-white"><Check className="h-6 w-6" aria-hidden /></span>}
          <p className="min-w-0 flex-1 leading-snug"><b className="block">{reminder ? say("A gentle reminder of your plan") : say("Within your plan")}</b><span className={reminder ? "text-white/80" : "text-neutral-700"}>{reminder ?? say("Nothing to say, so we stay quiet.")}</span></p>
          {reminder && <BellRing className="h-6 w-6 shrink-0 text-[hsl(42_60%_70%)]" aria-hidden />}
        </div>
      </div>
    </div>
  );
}
