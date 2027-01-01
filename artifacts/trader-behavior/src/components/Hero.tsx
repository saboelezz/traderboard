import { Fragment, startTransition, useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { CalendarDays, Check, Clock, Dna, HeartPulse, Layers, Pause, Play } from "lucide-react";
import { FeelingSea } from "@/components/FeelingSea";
import { Room } from "@/components/FigureParts";
import { StageLight } from "@/components/HeroLight";
import type { LINES } from "@/lib/lines";
import { noMotion, useMotion } from "@/lib/motion";
import { say } from "@/lib/say";
import { cn } from "@/lib/utils";

/** The figures of the blue first part, in order. `title` catches the eye, `gives` says in a few words what the visitor gets, `more` how. `time`: seconds until the next one, when nobody has touched them. `draws`: its name in HeroFigures.tsx, which is a file of its own: the page opens with the first figure, and the others come while it plays. */
const FIGURES = [
  { id: "feelings", icon: HeartPulse, name: "Feelings", time: 15, draws: null, title: "Your feelings trade too. Calm them.", gives: "See what each feeling costs you", more: "TraderBoard turns your trading history into one clear picture: which trades followed your plan, and what your feelings did to the rest." },
  { id: "numbers", icon: CalendarDays, name: "Numbers", time: 16, draws: "MonthNumbers", title: "You trade. We do the numbers.", gives: "Know what you really keep", more: "Your journal and calendar in one: each day’s result after all costs, your best weekday, and your notes beside every trade." },
  { id: "dna", icon: Dna, name: "Your DNA", time: 19, draws: "TradeDna", title: "Your trading DNA. Yours to change.", gives: "Know your habits, and grow", more: "Your patience, your hurry, your best days. It’s all in your own history." },
  { id: "accounts", icon: Layers, name: "Accounts", time: 10, draws: "AccountsBoard", title: "Many accounts. One board.", gives: "Read all your accounts as one", more: "Connect your exchanges with a read-only key, or bring a MetaTrader report. You see one result, one calendar and one set of habits." },
  { id: "hours", icon: Clock, name: "Hours", time: 14, draws: "HoursDial", title: "The market never sleeps. You should.", gives: "Find your best hours", more: "TraderBoard shows your results hour by hour, so you know when you’re at your best, and when a rest is the better move." },
] as const;
type Rest = typeof import("@/components/HeroFigures");
/** The banner lines that belong to one of these figures. The others stand over the first. */
const LINE_AT: Record<string, (typeof FIGURES)[number]["id"]> = { marks: "numbers", review: "numbers", lesson: "numbers", remember: "numbers", behind: "dna", who: "dna", fingerprint: "dna" };

/** The blue first part of the landing page: living figures, each with its own line, its own light and one thing the visitor gets. They take turns until someone touches one, and flow into each other like the scenes of a film; for someone who asked for less motion they only fade, unless they ask for the film (lib/motion.ts).
    `kind` says in plain words what TraderBoard is, over every line. `start` is the first button for a phone, so that it stands on the first screen; `actions` come after the text. `shared`: the banner line that brought the visitor here. */
export function Hero({ shared, kind, start, actions }: { shared?: (typeof LINES)[number]; kind: string; start: ReactNode; actions: ReactNode }) {
  const first = Math.max(0, FIGURES.findIndex(f => f.id === LINE_AT[shared?.id ?? ""]));
  const [[shown, last], setShown] = useState([first, -1]), [play, setPlay] = useState(true), [held, setHeld] = useState(false), [seen, setSeen] = useState(true), [moved, setMoved] = useState(false);
  const stage = useRef<HTMLElement>(null), mood = useRef("#3f6fc4"), words = useRef<HTMLDivElement>(null), dye = useRef(0);
  // The light follows at once. The title takes the colour a few times a second, and only the title: at every picture, or for the whole part, it made the browser work so hard that everything stuttered.
  const onMood = useCallback((color: string) => { mood.current = color; dye.current ||= window.setTimeout(() => { dye.current = 0; words.current?.style.setProperty("--mood", mood.current); }, 200); }, []);
  useEffect(() => {
    const look = new IntersectionObserver(([e]) => setSeen(e.isIntersecting), { threshold: 0.15 });
    look.observe(stage.current!);
    return () => look.disconnect();
  }, []);
  const [rest, setRest] = useState<Rest | null>(null), early = !!FIGURES[shown].draws;
  useEffect(() => {
    if (rest) return;
    // Without a line there is nothing to draw yet: it is asked for again with the next figure.
    const later = setTimeout(() => import("@/components/HeroFigures").then(all => all && startTransition(() => setRest(all)), () => {}), early ? 0 : 700);
    return () => clearTimeout(later);
  }, [rest, early, shown]);
  const head = useRef<HTMLHeadingElement>(null), stood = useRef(0);
  const go = (i: number) => { stood.current = head.current!.offsetTop; setMoved(true); setShown(([now, last]) => (now === i ? [now, last] : [i, now])); };
  // The one that left is drawn until it has faded away.
  useEffect(() => {
    if (last < 0) return;
    const away = setTimeout(() => setShown(([now]) => [now, -1]), noMotion() ? 1000 : 1700);
    return () => clearTimeout(away);
  }, [shown, last]);
  // One title has two lines, the next one three. What TraderBoard is glides from its place over the one to its place over the other.
  useLayoutEffect(() => {
    const el = head.current!, by = stood.current - el.offsetTop;
    if (moved && by && !noMotion()) el.firstElementChild!.animate([{ transform: `translateY(${by}px)` }, { transform: "none" }], { duration: 650, delay: 200, easing: "cubic-bezier(.3, 0, .2, 1)", fill: "backwards" });
  }, [shown, moved]);
  const [asksLess, moves, setMoves] = useMotion();
  const choice = asksLess && <button type="button" onClick={() => { setMoves(!moves); setPlay(true); }} className="min-h-11 whitespace-nowrap rounded px-1 font-semibold text-white underline underline-offset-4 hover:no-underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white">{moves ? say("Play it calmly") : say("See it move")}</button>;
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
      <StageLight key={+moves} mood={mood} stage={stage} />
      <div className="mx-auto grid w-full max-w-[84rem] grid-cols-[minmax(0,1fr)] gap-x-10 px-5 pb-6 sm:px-8 lg:min-h-[min(calc(100svh-4.75rem),56rem)] lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:grid-rows-[minmax(0,1fr)_minmax(0,1fr)_auto]">
        <div ref={words} className="grid pt-2 lg:self-end lg:pt-0">
          <h1 key={shown} ref={head} className={cn("hero-title", moved && "hero-in")}>{what}{" "}
              {title.split(/(?<=[.。])\s*(?=\S)/).map((part, p) => <span key={p} className={cn(p > 0 && "hero-second")}>{part.split(" ").map((word, i) => <Fragment key={i}><span className="hero-word" style={{ animationDelay: `${(p * 3 + i) * 55 + 280}ms` }}>{word}</span>{" "}</Fragment>)}</span>)}
            </h1>
          {FIGURES.map((f, i) => <p key={f.id} aria-hidden data-left={moved && i === last || undefined} className="hero-title hero-copy">{what}{titleOf(i).split(/(?<=[.。])\s*(?=\S)/).map((part, p) => <span key={p} className={cn(p > 0 && "hero-second")}>{part} </span>)}</p>)}
          <div className="mt-4 flex items-start gap-3 text-xl font-semibold leading-snug sm:text-2xl">
            <span className="mt-0.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[hsl(var(--gold))] text-brand"><Check className="h-4 w-4" strokeWidth={3} aria-hidden /></span>
            <div className="grid"><p key={shown} className={cn("[grid-area:1/1]", moved && "hero-in-text")}>{say(FIGURES[shown].gives)}</p>{FIGURES.map((f, i) => <p key={f.id} aria-hidden data-left={moved && i === last || undefined} className="hero-copy [grid-area:1/1]">{say(f.gives)}</p>)}</div>
          </div>
          <div className="mt-5 lg:hidden">{start}</div>
        </div>

        <div className="order-2 grid lg:order-none lg:content-start lg:col-start-1 lg:row-start-2 lg:pb-5">
          <div className="mt-6 grid max-w-[44ch] text-pretty text-lg leading-relaxed text-white/90 lg:mt-5">
            <p key={shown} className={cn("[grid-area:1/1]", moved && "hero-in-text")}>{say(FIGURES[shown].more)}</p>
            {FIGURES.map((f, i) => <p key={f.id} aria-hidden data-left={moved && i === last || undefined} className="hero-copy [grid-area:1/1]">{say(f.more)}</p>)}
          </div>
          {actions}
        </div>

        <div className="grid self-center lg:col-start-2 lg:row-span-2 lg:row-start-1" onPointerDown={() => setHeld(true)} onPointerCancel={() => setHeld(false)} onPointerUp={() => { setHeld(false); setPlay(false); }} onKeyDown={e => { if (e.key !== "Tab") setPlay(false); }}>
          <Room />
          {FIGURES.map(({ id, draws }, i) => {
            const on = i === shown, Figure = draws ? rest?.[draws] : FeelingSea;
            return <div key={id + moves} id={`figure-${id}`} role="tabpanel" aria-labelledby={`show-${id}`} inert={!on} data-on={on || undefined} data-left={i === last || undefined} className="hero-scene min-w-0">{Figure && <Figure on={on} live={on || i === last} play={on && alive} onMood={onMood} />}</div>;
          })}
          {rest && last >= 0 && !noMotion() && <rest.Flight key={shown} from={FIGURES[last].id} to={FIGURES[shown].id} />}
        </div>

        <div className="order-1 mt-3 flex items-stretch gap-1 border-t border-white/15 sm:gap-3 lg:order-none lg:col-span-2 lg:mt-0">
          <div role="tablist" aria-label={say("What your trades can show")} ref={names} className="relative flex min-w-0 flex-1 overflow-x-auto [scrollbar-width:none]">
            {FIGURES.map(({ id, icon: Icon, name, time }, i) => (
              <button key={id} type="button" role="tab" id={`show-${id}`} aria-controls={`figure-${id}`} aria-selected={i === shown} onClick={() => { setPlay(false); go(i); }}
                className={cn("relative flex min-h-14 min-w-max flex-1 shrink-0 flex-col items-center justify-center gap-1 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-white sm:flex-row sm:gap-2.5 sm:text-base", i === shown ? "text-white" : "text-white/80 hover:text-white")}>
                {i === shown && <span className="absolute inset-x-0 top-0 h-[3px] overflow-hidden bg-white/20"><span key={`${shown}${play}`} className={cn("hero-time", play && "hero-runs")} style={{ animationDuration: `${time}s`, animationPlayState: seen && !held ? "running" : "paused" }} onAnimationEnd={() => go((shown + 1) % FIGURES.length)} /></span>}
                <Icon className="h-5 w-5 shrink-0" aria-hidden /><span className="whitespace-nowrap px-1 text-center">{say(name)}</span>
              </button>
            ))}
          </div>
          {choice && <span title={say("Your device asks for less motion.")} className="hidden items-center text-sm lg:flex">{choice}</span>}
          <button type="button" onClick={() => setPlay(!play)} aria-label={play ? say("Pause") : say("Play")} className="inline-flex w-11 shrink-0 items-center justify-center text-white/70 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-white">
            {play ? <Pause className="h-5 w-5" aria-hidden /> : <Play className="h-5 w-5" aria-hidden />}
          </button>
        </div>
        {choice && <p className="order-1 text-center text-sm text-white/85 lg:hidden">{say("Your device asks for less motion.")} {choice}</p>}
      </div>
    </section>
  );
}
