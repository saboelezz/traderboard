import { Fragment, startTransition, useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { Check, Clock, Coins, HeartPulse, Layers, NotebookPen, Pause, Play, UserRound, Waves } from "lucide-react";
import { HabitBoard, type FigureProps } from "@/components/HabitBoard";
import { AccountsBoard, CalmSea, CostTower, HoursDial, MarketWalk, TraderCloud } from "@/components/HeroFigures";
import { noMotion, StageLight } from "@/components/HeroLight";
import type { LINES } from "@/lib/lines";
import { say } from "@/lib/say";
import { cn } from "@/lib/utils";

/** The figures of the blue first part, in order. `title` catches the eye, `gives` says in a few words what the visitor gets, `more` how. `time`: seconds until the next one, when nobody has touched them. */
const FIGURES = [
  { id: "feelings", icon: HeartPulse, name: "Feelings", time: 12, Figure: HabitBoard, title: "Your feelings trade too", gives: "See what each feeling costs you", more: "TraderBoard turns your trading history into one clear picture: which trades followed your plan, and what your feelings did to the rest." },
  { id: "accounts", icon: Layers, name: "Accounts", time: 9, Figure: AccountsBoard, title: "Many accounts. One board.", gives: "Read all your accounts as one", more: "Connect your exchanges with a read-only key, or bring a MetaTrader report. You see one result, one calendar and one set of habits." },
  { id: "costs", icon: Coins, name: "Costs", time: 9, Figure: CostTower, title: "Wins are loud. Costs whisper.", gives: "Know what you really keep", more: "Losses, fees, funding, even your own expenses. TraderBoard counts them all and shows you what stays." },
  { id: "hours", icon: Clock, name: "Hours", time: 12, Figure: HoursDial, title: "The market never sleeps. You should.", gives: "Find your best hours", more: "TraderBoard shows your results hour by hour, so you know when you’re at your best, and when a rest is the better move." },
  { id: "review", icon: NotebookPen, name: "Reviews", time: 13, Figure: MarketWalk, title: "Every move gets its mark", gives: "Learn from every trade", more: "Pick a week or a month, and read a review of your own trades: what went well, and what to work on next." },
  { id: "calm", icon: Waves, name: "Calm", time: 11, Figure: CalmSea, title: "Calm is a strategy", gives: "Keep to your own rules", more: "The market will always swing. TraderBoard keeps your own rules beside you, with a kind word when a trade drifts from them." },
  { id: "you", icon: UserRound, name: "You", time: 13, Figure: TraderCloud, title: "Meet the trader behind the trades", gives: "Know your habits, and grow", more: "Your patience, your hurry, your best days. It’s all in your own history." },
] as const satisfies readonly { Figure: (p: FigureProps) => ReactNode; [k: string]: unknown }[];
/** The banner lines that belong to one of these figures. The others stand over the first. */
const LINE_AT: Record<string, (typeof FIGURES)[number]["id"]> = { calm: "calm", swing: "calm", slow: "calm", breathe: "calm", straight: "calm", marks: "review", review: "review", lesson: "review", behind: "you", who: "you", fingerprint: "you" };

/** The blue first part of the landing page: living figures, each with its own line, its own light and one thing the visitor gets. They take turns until someone touches one.
    `kind` says in plain words what TraderBoard is, over every line. `start` is the first button for a phone, so that it stands on the first screen; `actions` come after the text. `shared`: the banner line that brought the visitor here. */
export function Hero({ shared, kind, start, actions }: { shared?: (typeof LINES)[number]; kind: string; start: ReactNode; actions: ReactNode }) {
  const first = Math.max(0, FIGURES.findIndex(f => f.id === LINE_AT[shared?.id ?? ""]));
  const [shown, setShown] = useState(first), [play, setPlay] = useState(() => !noMotion()), [held, setHeld] = useState(false), [seen, setSeen] = useState(true), [moved, setMoved] = useState(false);
  const stage = useRef<HTMLElement>(null), mood = useRef("#3f6fc4");
  const onMood = useCallback((color: string) => { mood.current = color; stage.current?.style.setProperty("--mood", color); }, []);
  useEffect(() => {
    const look = new IntersectionObserver(([e]) => setSeen(e.isIntersecting), { threshold: 0.15 });
    look.observe(stage.current!);
    return () => look.disconnect();
  }, []);
  // The page opens with one figure. The boards of the others are drawn a moment later, so nobody waits for what is still hidden.
  const [rest, setRest] = useState(false);
  useEffect(() => {
    const later = setTimeout(() => startTransition(() => setRest(true)), 700);
    return () => clearTimeout(later);
  }, []);
  const go = (i: number) => { setMoved(true); setShown(i); };
  // On a phone the row of names is wider than the screen. The one that is shown slides into view.
  const names = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const row = names.current!, tab = row.children[shown] as HTMLElement;
    row.scrollTo({ left: tab.offsetLeft - (row.clientWidth - tab.offsetWidth) / 2, behavior: noMotion() ? "auto" : "smooth" });
  }, [shown]);
  const titleOf = (i: number) => say(shared && i === first ? shared.line : FIGURES[i].title);
  const title = titleOf(shown), alive = play && seen && !held, what = <span className="hero-kind">{kind}</span>;

  return (
    <section ref={stage} className="hero dark relative isolate -mt-[4.75rem] overflow-clip bg-brand pt-[4.75rem] text-white">
      <StageLight mood={mood} stage={stage} />
      <div className="mx-auto grid w-full max-w-[84rem] grid-cols-[minmax(0,1fr)] gap-x-10 px-5 pb-6 sm:px-8 lg:min-h-[min(calc(100svh-4.75rem),56rem)] lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:grid-rows-[minmax(0,1fr)_minmax(0,1fr)_auto]">
        <div className="grid pt-2 lg:self-end lg:pt-0">
          <h1 key={shown} className={cn("hero-title", moved && "hero-in")}>{what}{" "}
              {title.split(/(?<=[.。])\s*(?=\S)/).map((part, p) => <span key={p} className={cn(p > 0 && "hero-second")}>{part.split(" ").map((word, i) => <Fragment key={i}><span className="hero-word" style={{ animationDelay: `${(p * 3 + i) * 55}ms` }}>{word}</span>{" "}</Fragment>)}</span>)}
            </h1>
          {FIGURES.map((f, i) => <p key={f.id} aria-hidden className="hero-title invisible">{what}{titleOf(i)}</p>)}
          <div className="mt-4 flex items-start gap-3 text-xl font-semibold leading-snug sm:text-2xl">
            <span className="mt-0.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[hsl(var(--gold))] text-brand"><Check className="h-4 w-4" strokeWidth={3} aria-hidden /></span>
            <div className="grid"><p key={shown} className={cn("[grid-area:1/1]", moved && "hero-in-text")}>{say(FIGURES[shown].gives)}</p>{FIGURES.map(f => <p key={f.id} aria-hidden className="invisible [grid-area:1/1]">{say(f.gives)}</p>)}</div>
          </div>
          <div className="mt-5 lg:hidden">{start}</div>
        </div>

        <div className="order-2 grid lg:order-none lg:content-start lg:col-start-1 lg:row-start-2 lg:pb-5">
          <div className="mt-6 grid max-w-[44ch] text-pretty text-lg leading-relaxed text-white/90 lg:mt-5">
            <p key={shown} className={cn("[grid-area:1/1]", moved && "hero-in-text")}>{say(FIGURES[shown].more)}</p>
            {FIGURES.map(f => <p key={f.id} aria-hidden className="invisible [grid-area:1/1]">{say(f.more)}</p>)}
          </div>
          {actions}
        </div>

        <div className="grid self-center lg:col-start-2 lg:row-span-2 lg:row-start-1" onPointerDown={() => setHeld(true)} onPointerCancel={() => setHeld(false)} onPointerUp={() => { setHeld(false); setPlay(false); }} onKeyDown={e => { if (e.key !== "Tab") setPlay(false); }}>
          {FIGURES.map(({ id, Figure }, i) => (
            <div key={id} id={`figure-${id}`} role="tabpanel" aria-labelledby={`show-${id}`} inert={i !== shown} className={cn("min-w-0 self-center transition-[opacity,scale,visibility] duration-500 ease-out [grid-area:1/1] motion-reduce:transition-none", i !== shown && "invisible scale-95 opacity-0")}>
              <Figure on={i === shown} play={i === shown && alive} drawn={i === shown || rest} onMood={onMood} />
            </div>
          ))}
        </div>

        <div className="order-1 mt-3 flex items-stretch gap-1 border-t border-white/15 sm:gap-3 lg:order-none lg:col-span-2 lg:mt-0">
          <div role="tablist" aria-label={say("What your trades can show")} ref={names} className="relative flex min-w-0 flex-1 overflow-x-auto [scrollbar-width:none]">
            {FIGURES.map(({ id, icon: Icon, name, time }, i) => (
              <button key={id} type="button" role="tab" id={`show-${id}`} aria-controls={`figure-${id}`} aria-selected={i === shown} onClick={() => { setPlay(false); go(i); }}
                className={cn("relative flex min-h-14 min-w-max flex-1 shrink-0 flex-col items-center justify-center gap-1 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-white sm:flex-row sm:gap-2.5 sm:text-base", i === shown ? "text-white" : "text-white/80 hover:text-white")}>
                {i === shown && <span className="absolute inset-x-0 top-0 h-[3px] overflow-hidden bg-white/20"><span key={`${shown}${play}`} className={cn("hero-time", play && "hero-runs")} style={{ animationDuration: `${time}s`, animationPlayState: seen && !held ? "running" : "paused" }} onAnimationEnd={() => go((shown + 1) % FIGURES.length)} /></span>}
                <Icon className="h-5 w-5 shrink-0" aria-hidden /><span className="whitespace-nowrap px-1 text-center max-sm:min-w-[4.2rem]">{say(name)}</span>
              </button>
            ))}
          </div>
          <button type="button" onClick={() => setPlay(!play)} aria-label={play ? say("Pause") : say("Play")} className="hero-pause inline-flex w-11 shrink-0 items-center justify-center text-white/70 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-white">
            {play ? <Pause className="h-5 w-5" aria-hidden /> : <Play className="h-5 w-5" aria-hidden />}
          </button>
        </div>
      </div>
    </section>
  );
}
