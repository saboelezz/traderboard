import { useId, useState, type PointerEvent } from "react";
import { BellRing, Check, CircleAlert } from "lucide-react";
import { LogoMark, Rook } from "@/components/Logo";
import { Slider } from "@/components/ui/slider";
import { holdText, RULES, ruleText, STRATEGIES, type RuleId, type StrategyId } from "@/lib/strategies";
import { say } from "@/lib/say";
import { cn } from "@/lib/utils";

/** Hours a trade can be open for on the slider, from five minutes to two years. */
const HOURS = [1 / 12, 0.25, 0.5, 1, 2, 4, 8, 12, 18, 30, 48, 72, 120, 168, 240, 336, 504, 720, 1440, 2160, 4320, 8760, 17520];

/** The drawing's size, and the room a trade at its edge needs. Small moves take more of the height, so a 2% limit can be seen beside a 20% one. */
const W = 640, H = 232, EDGE = 28, MOST = 20;
const across = (i: number) => EDGE + i / (HOURS.length - 1) * (W - 2 * EDGE);
const up = (move: number) => H / 2 - Math.sign(move) * Math.sqrt(Math.abs(move) / MOST) * (H / 2 - EDGE);
const within = (v: number, low: number, high: number) => Math.min(high, Math.max(low, v));

/** The trade on a board: time runs across, price up, and the gold area is the plan. The rook can be dragged; the sliders below do the same with the keyboard. */
function PlanBoard({ time, move, maxHold, maxLoss, onMove }: { time: number; move: number; maxHold?: number; maxLoss?: number; onMove: (time: number, move: number) => void }) {
  const id = useId(), x = across(time), y = up(move);
  const right = maxHold ? across(HOURS.filter(h => h <= maxHold).length - 0.5) : W, low = maxLoss ? up(-maxLoss - 0.25) : H, past = x > right || y > low;
  // The way the price took is invented: a line from the start to the rook that trembles in between.
  const way = "M" + Array.from({ length: 61 }, (_, i) => { const p = i / 60; return `${(EDGE + (x - EDGE) * p).toFixed(1)} ${(H / 2 + (y - H / 2) * p + Math.sin(p * Math.PI) * 15 * (Math.sin(p * 17) * 0.6 + Math.sin(p * 41) * 0.5)).toFixed(1)}`; }).join("L");
  const drag = (e: PointerEvent<SVGSVGElement>) => {
    const box = e.currentTarget.getBoundingClientRect(), px = (e.clientX - box.left) / box.width * W, t = within((H / 2 - (e.clientY - box.top) / box.height * H) / (H / 2 - EDGE), -1, 1);
    onMove(within(Math.round((px - EDGE) / (W - 2 * EDGE) * (HOURS.length - 1)), 0, HOURS.length - 1), Math.round(Math.sign(t) * t * t * MOST * 2) / 2);
  };
  return (
    <svg viewBox={`0 0 ${W} ${H}`} direction="ltr" role="img" aria-label={say("The trade on a board: time runs across, price runs up, and the gold area is your plan.")} className="block h-auto w-full cursor-pointer touch-pan-y select-none rounded-2xl"
      onPointerDown={e => { e.currentTarget.setPointerCapture(e.pointerId); drag(e); }} onPointerMove={e => { if (e.buttons) drag(e); }}>
      <pattern id={`${id}b`} width="80" height="80" patternUnits="userSpaceOnUse"><path d="M0 0h80v80H0z" fill="#F6F3EC" /><path d="M0 0h40v40H0zM40 40h40v40H40z" fill="#ECE6D9" /></pattern>
      <clipPath id={`${id}p`}><rect width={right} height={low} /></clipPath>
      <rect width={W} height={H} fill={`url(#${id}b)`} />
      <rect width={right} height={low} fill="#E0C485" fillOpacity=".42" />
      <path d={`M0 ${low}H${right}V0`} fill="none" stroke="#96691A" strokeWidth="2" strokeDasharray="7 6" />
      <text x="16" y="29" fontSize="17" fontWeight="700" fill="#6E4C10">{say("Your plan")}</text>
      <g fill="none" strokeWidth="4" strokeLinejoin="round" strokeLinecap="round"><path d={way} stroke="#E25A50" /><path d={way} stroke="#0F1C37" clipPath={`url(#${id}p)`} /></g>
      <circle cx={EDGE} cy={H / 2} r="6" fill="#0F1C37" />
      <g transform={`translate(${x} ${y})`} className="cursor-grab touch-none active:cursor-grabbing">
        <circle r="25" fill="#0F1C37" stroke={past ? "#E25A50" : "#E0C485"} strokeWidth="4" className="transition-[stroke]" /><Rook bare y={12} width={24} />
      </g>
    </svg>
  );
}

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
          <button key={s.id} type="button" role="radio" aria-checked={s.id === id} onClick={() => setId(s.id)} className={cn("flex min-h-[3.9rem] w-full items-center justify-between gap-4 rounded-xl px-4 text-start transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring", s.id === id ? "bg-brand text-white dark:bg-accent" : "hover:bg-brand/[.07] dark:hover:bg-white/[.07]")}>
            <span className="font-name text-xl font-bold sm:text-2xl">{say(s.name)}</span>
            <span className={cn("text-end text-sm sm:shrink-0", s.id === id ? "text-white/75" : "text-neutral-600 dark:text-muted-foreground")}>{say(s.time)}</span>
          </button>
        ))}
      </div>

      <div className="flex flex-col overflow-hidden rounded-3xl bg-white shadow-[0_30px_60px_-40px_rgb(21_41_79/.55)] dark:border dark:border-border dark:bg-popover">
        <div className="space-y-7 p-6 sm:p-8">
          <p className="text-balance text-xl font-semibold">{say("Say you bought Bitcoin. Drag the rook, and see what we would tell you.")}</p>
          <PlanBoard time={time} move={move} maxHold={rules.max_hold} maxLoss={rules.max_loss} onMove={(t, m) => { setTime(t); setMove(m); }} />
          <div className="grid gap-7 sm:grid-cols-2 sm:gap-10">
          <div>
            <span className="flex justify-between gap-4"><span className="text-neutral-600 dark:text-muted-foreground">{say("Open for")}</span><b className="tabular-nums">{holdText(hours)}</b></span>
            <Slider label={say("Open for")} valueText={holdText(hours)} className="mt-3 py-2" min={0} max={HOURS.length - 1} step={1} value={[time]} onValueChange={([v]) => setTime(v)} />
          </div>
          <div>
            <span className="flex justify-between gap-4"><span className="text-neutral-600 dark:text-muted-foreground">{say("The price went")}</span><b className={cn("tabular-nums", move < 0 ? "text-red-500" : move > 0 && "text-emerald-500")}>{went}</b></span>
            <Slider label={say("The price went")} valueText={went} className="mt-3 py-2" min={-20} max={20} step={0.5} value={[move]} onValueChange={([v]) => setMove(v)} />
          </div>
          </div>
          <ul className="grid gap-x-8 gap-y-2.5 border-t border-neutral-200 pt-6 dark:border-border sm:grid-cols-2">
            {RULES.filter(r => rules[r.id] !== undefined).map(r => (
              <li key={r.id} className={cn("flex items-start gap-3", past[r.id] ? "font-semibold text-amber-800 dark:text-amber-300" : "text-neutral-700 dark:text-muted-foreground")}>
                {past[r.id] ? <CircleAlert className="mt-1 h-4 w-4 shrink-0" aria-label={say("Past your plan")} /> : <Check className="mt-1 h-4 w-4 shrink-0 text-emerald-500" aria-hidden />}
                {ruleText(r.id, rules[r.id]!)}
              </li>
            ))}
          </ul>
        </div>
        <div aria-live="polite" className={cn("mt-auto flex min-h-28 items-center gap-4 p-6 transition-colors duration-300 sm:px-8", reminder ? "bg-brand text-white" : "bg-emerald-600/10")}>
          {reminder ? <LogoMark size={44} /> : <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-emerald-600 text-white dark:bg-emerald-700"><Check className="h-6 w-6" aria-hidden /></span>}
          <p className="min-w-0 flex-1 leading-snug"><b className="block">{reminder ? say("A gentle reminder of your plan") : say("Within your plan")}</b><span className={reminder ? "text-white/80" : "text-neutral-700 dark:text-muted-foreground"}>{reminder ?? say("Nothing to say, so we stay quiet.")}</span></p>
          {reminder && <BellRing className="h-6 w-6 shrink-0 text-[hsl(42_60%_70%)]" aria-hidden />}
        </div>
      </div>
    </div>
  );
}
