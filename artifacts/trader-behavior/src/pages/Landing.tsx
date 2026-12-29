import { COMPANY } from "@/lib/company";
import { useEffect, useState, type ReactNode } from "react";
import { BellOff, BookOpen, CalendarDays, ChevronDown, FileUp, KeyRound, Languages, NotebookPen, PenLine, ShieldCheck, Trash2, Users, Wallet, ZoomIn, type LucideIcon } from "lucide-react";
import { ForexWelcome } from "@/components/ForexWelcome";
import { HabitBoard } from "@/components/HabitBoard";
import { LineBanners } from "@/components/LineBanners";
import { Logo } from "@/components/Logo";
import { OpponentBoard } from "@/components/OpponentBoard";
import { PlanCards, PRICES } from "@/components/PlanCards";
import { TryStrategy } from "@/components/TryStrategy";
import { Button } from "@/components/ui/button";
import { MoveMark, VolumeBoard, type Mark } from "@/components/VolumeBoard";
import { LanguageMenu } from "@/components/Languages";
import { useI18n } from "@/lib/i18n";
import { enterExample } from "@/lib/example";
import { LINES } from "@/lib/lines";
import { contactEmail } from "@/lib/runtime-config";
import { say } from "@/lib/say";
import { cn } from "@/lib/utils";

const base = import.meta.env.BASE_URL.replace(/\/$/, "");
const wrap = "mx-auto w-full max-w-[84rem] px-5 sm:px-8";
const NAVY = "dark bg-brand text-white";
const focus = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";
const big = "min-h-12 px-7 text-base";

const Start = ({ className }: { className?: string }) => <Button asChild className={cn(big, className)}><a href={`${base}/sign-up`}>{say("Start free")}</a></Button>;
const Example = () => <Button variant="outline" className={cn(big, "btn-clear")} onClick={() => enterExample()}>{say("See an example account")}</Button>;
const Heading = ({ children, className }: { children: ReactNode; className?: string }) => <h2 className={cn("max-w-[22ch] text-balance font-name text-4xl font-bold leading-[1.08] sm:text-5xl lg:text-6xl", className)}>{children}</h2>;
const Lead = ({ children, className }: { children: ReactNode; className?: string }) => <p className={cn("mt-5 max-w-[56ch] text-lg leading-relaxed", className)}>{children}</p>;

/** A heading over a few lines, each with its sign. */
const Lines = ({ title, lines }: { title: string; lines: (readonly [LucideIcon, string])[] }) => (
  <div>
    <Heading className="lg:text-5xl">{title}</Heading>
    <ul className="mt-7 divide-y divide-brand/15">
      {lines.map(([Icon, text]) => <li key={text} className="flex min-h-[4.75rem] items-center gap-4 py-3 text-lg leading-snug"><Icon className="h-6 w-6 shrink-0" aria-hidden />{text}</li>)}
    </ul>
  </div>
);

/** A trader's week, marked like a game of chess. Press a move to see it on the board. */
function Review() {
  const [active, setActive] = useState(2);
  const moves: [Mark, string, string, string][] = [
    ["!", say("Followed the plan"), say("Good move"), say("Calm. You waited for your price and kept to your limit.")],
    ["??", say("Bought the top in excitement"), say("Blunder"), say("Excitement. The price had just jumped, and you jumped after it.")],
    ["??", say("Doubled the size after a loss"), say("Blunder"), say("Revenge. You wanted the money back at once.")],
    ["?", say("Sold the bottom in fear"), say("Lesson"), say("Fear. Your plan still had room, and you left early.")],
    ["!!", say("Waited, then kept the plan"), say("Best move"), say("Patience. The same feeling came back, and you let it pass.")],
  ];
  return (
    <figure className="mt-12 grid items-center gap-10 lg:grid-cols-[minmax(0,6fr)_minmax(0,6fr)] lg:gap-16">
      <VolumeBoard active={active} className="mx-auto max-w-xl" />
      <div>
        <ol className="divide-y divide-white/15">
          {moves.map(([mark, text, verdict, why], i) => (
            <li key={text}>
              <button type="button" aria-expanded={i === active} onClick={() => setActive(i)} className={cn("flex w-full items-start gap-4 rounded-lg py-5 text-start transition-opacity", focus, i !== active && "opacity-65 hover:opacity-100")}>
                <MoveMark mark={mark} />
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-baseline justify-between gap-x-4"><span className="text-xl font-semibold leading-snug">{text}</span><span className="text-sm text-white/75">{verdict}</span></span>
                  {i === active && <span className="mt-1.5 block leading-relaxed text-white/85">{why}</span>}
                </span>
              </button>
            </li>
          ))}
        </ol>
        <figcaption className="mt-6 text-sm text-white/65">{say("An example with invented numbers. Each square shows sold × bought, and the outlined ones were the busiest.")}</figcaption>
      </div>
    </figure>
  );
}

/** Pictures of the example account's pages (public/landing, 1050 by 600 pixels of the page at double size), one at a time. Take them again when those pages change.
    The last four numbers place the gold ring, in percent of the picture: left, top, width, height. A press looks closer at it. */
function Inside() {
  const [shown, setShown] = useState(0), [near, setNear] = useState(false);
  const views = [
    [NotebookPen, "review", say("A review ready for you"), say("Pick a week, a month or your own dates, and read what went well and what to work on next."), 66.6, 36.6, 31.6, 41.4],
    [CalendarDays, "calendar", say("Your best and toughest days"), say("Every day of your year in green or red, so you can see when you trade at your best."), 66.4, 23.8, 16, 14.2],
    [Wallet, "result", say("Your real result"), say("What is left after every fee, by day, coin and habit, in riyals, dollars or another currency."), 82, 30.4, 16.4, 14.6],
    [BookOpen, "library", say("Built on research"), say("Every habit we measure comes from published studies. Look them up yourself, among more than 1,300 works."), 66.6, 74.6, 31.8, 17.6],
  ] as const;
  const [, id, title, text, left, top, width, height] = views[shown];
  return (
    <div className="mt-12">
      <div role="tablist" aria-label={say("What you get")} className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        {views.map(([Icon, id, title], i) => (
          <button key={id} type="button" role="tab" id={`tab-${id}`} aria-controls="inside" aria-selected={i === shown} onClick={() => { setShown(i); setNear(false); }} className={cn("flex min-h-14 items-center gap-3 rounded-xl px-4 text-start font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand", i === shown ? "bg-brand text-white" : "bg-[#F6F3EC] hover:bg-[#ECE6D9]")}>
            <Icon className="h-5 w-5 shrink-0" aria-hidden />{title}
          </button>
        ))}
      </div>
      <figure id="inside" role="tabpanel" aria-labelledby={`tab-${id}`} className="mt-6">
        <figcaption className="max-w-[70ch] text-lg text-neutral-700">{text}</figcaption>
        <div dir="ltr" className="chess-bg mt-6 overflow-hidden rounded-3xl bg-brand p-3 [--candles:none]! [--sq:110px] sm:p-10">
          <button type="button" aria-pressed={near} onClick={() => setNear(!near)} className={cn("relative block w-full overflow-hidden rounded-xl text-start sm:rounded-2xl", near ? "cursor-zoom-out" : "cursor-zoom-in", focus)}>
            {/* On a phone the picture is wider than the screen and stands with the ring in view. */}
            <span className="block max-md:w-[190%] max-md:-translate-x-[47.3%]">
              <span className="relative block transition-transform duration-700 ease-out motion-reduce:transition-none" style={{ transformOrigin: `${left + width / 2}% ${top + height / 2}%`, transform: near ? "scale(1.75)" : undefined }}>
                <img src={`${base}/landing/${id}.webp`} alt={`${title}. ${say("Example")}`} width={2100} height={1200} loading="lazy" decoding="async" className="block h-auto w-full max-w-none" />
                <span key={id} className="look-here" style={{ left: `${left}%`, top: `${top}%`, width: `${width}%`, height: `${height}%` }} />
              </span>
            </span>
            <span className="absolute bottom-3 left-3 inline-flex min-h-11 items-center gap-2 rounded-full bg-brand px-4 text-sm font-semibold text-white sm:bottom-5 sm:left-5"><ZoomIn className="h-4 w-4" aria-hidden />{say("Look closer")}</span>
          </button>
        </div>
      </figure>
    </div>
  );
}

/** The first page a visitor sees. It lets them try what TraderBoard does: feelings on a board, their strategy, their moves. Navy, ivory and gold; green and red are kept for money. */
export default function Landing() {
  const { t } = useI18n();
  useEffect(() => { document.title = `TraderBoard Beta: ${say("Stop losing to your emotions")}`; return () => { document.title = "TraderBoard Beta"; }; }, [t]);

  // Someone who followed a shared banner reads its line first.
  const shared = LINES.find(l => l.id === new URLSearchParams(location.search).get("line"));
  const title = shared?.line ?? "Stop losing to your emotions";

  const bring = [
    [FileUp, say("Upload a file from Binance, Bybit, OKX, KuCoin, Bitget or MetaTrader.")],
    [KeyRound, say("Or connect your exchange with a read-only key.")],
    [PenLine, say("Or add trades by hand.")],
    [Languages, `${say("In your language")}: ${say("Arabic, English, Turkish, Spanish, Chinese, Russian and Korean.")}`],
  ] as const;
  const trust = [
    [ShieldCheck, say("Connections are read-only. We refuse any key that can withdraw money.")],
    [Users, say("No other user can see your trades.")],
    [Trash2, say("Delete your account and all your data at any time.")],
    [BellOff, say("No trading signals, and no advice to buy or sell.")],
  ] as const;
  // Kept left to right, or Arabic would show 9$.
  const [a, b, c] = PRICES.map(p => `\u2066${p}\u2069`);
  const faq = [
    [say("Will it tell me what to buy?"), say("No. TraderBoard looks only at the trades you have already made. It never gives signals or advice.")],
    [say("Is it only for crypto?"), say("No. It also reads MetaTrader 4 and 5 reports, with forex, gold and indices, and you can add any trade by hand.")],
    [say("How many trades do I need?"), say("Your results show from the very first trade. Habits take more trades to see clearly, and TraderBoard tells you when there aren’t enough yet.")],
    [say("Do I have to connect my exchange?"), say("No. You can upload a file instead. If you do connect, use a read-only key. We never ask for your exchange password.")],
    [say("What does it cost?"), say("It’s free during the beta. After that you choose a plan: {a}, {b} or {c} a month, in US dollars.", { a, b, c })],
  ];

  return (
    <div className="min-h-screen overflow-x-clip bg-white text-brand">
      <div className={NAVY}>
        <header className={cn(wrap, "flex flex-wrap items-center justify-between gap-3 max-sm:gap-x-2 py-4")}>
          <Logo size={46} className="text-brand-cream max-sm:text-[26px]!" />
          <nav className="flex items-center gap-1 sm:gap-3">
            <LanguageMenu />
            <Button asChild variant="outline" className="btn-clear min-h-11 px-5 max-sm:px-3.5"><a href={`${base}/sign-in`}>{say("Sign in")}</a></Button>
          </nav>
        </header>
        <section className={cn(wrap, "grid items-center gap-x-10 gap-y-10 pb-14 pt-6 lg:min-h-[min(calc(100svh-4.25rem),54rem)] lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:pb-10 lg:pt-0")}>
          <div>
            <h1 className={cn("text-balance font-name font-bold", title.length > 30 ? "max-w-[18ch] text-4xl leading-[1.08] sm:text-5xl xl:text-6xl" : "max-w-[12ch] text-5xl leading-[1.02] sm:text-7xl xl:text-[5.75rem]")}>{say(title)}</h1>
            <p className="mt-6 max-w-[40ch] text-pretty text-lg leading-relaxed text-white/85 sm:text-xl">{say("TraderBoard turns your trading history into one clear picture: which trades followed your plan, and what your feelings did to the rest.")}</p>
            <div className="mt-8 flex flex-wrap gap-3"><Start /><Example /></div>
            <p className="mt-5 text-sm text-white/70">{say("Free during the beta. No card, no trading signals.")}</p>
          </div>
          <HabitBoard />
        </section>
      </div>

      <main>
        <section id="strategies" className="scroll-mt-4 bg-[#F6F3EC] py-20 sm:py-28">
          <div className={wrap}>
            <Heading>{say("You choose the strategy. We remind you of it.")}</Heading>
            <Lead className="text-neutral-700">{say("No signals, and never what to buy. Just a kind word when a trade drifts from your own rules.")}</Lead>
            <div className="mt-12"><TryStrategy /></div>
            <p className="mt-10 text-neutral-700">{say("Every strategy comes with the books and studies behind it.")} <a href={`${base}/strategy-guide`} className={cn("rounded font-semibold underline underline-offset-4 hover:no-underline", focus)}>{say("Read how each one works")}</a></p>
          </div>
        </section>

        <section className={cn(NAVY, "py-20 sm:py-32")}>
          <div className={wrap}>
            <Heading>{say("Review your trades like a chess player reviews a game")}</Heading>
            <Lead className="text-white/85">{say("The market is your board, and every trade is a move.")}</Lead>
            <Review />
          </div>
        </section>

        <section id="lines" className="scroll-mt-4 bg-[#F6F3EC] py-20 sm:py-28">
          <div className={wrap}>
            <Heading>{say("Find the line that speaks to you")}</Heading>
            <Lead className="text-neutral-700">{say("Save it, share it, or keep it beside your screen.")}</Lead>
          </div>
          <LineBanners first={shared?.id} />
        </section>

        <section className={cn(wrap, "py-20 sm:py-32")}>
          <Heading>{say("Your trades remember what you forget")}</Heading>
          <Inside />
        </section>

        <ForexWelcome />

        <section id="how" className="scroll-mt-4 bg-[#F6F3EC] py-20 sm:py-28">
          <div className={cn(wrap, "grid gap-14 lg:grid-cols-2 lg:gap-20")}>
            <Lines title={say("Bring your trades")} lines={[...bring]} />
            <Lines title={say("Your trades stay yours")} lines={[...trust]} />
          </div>
        </section>

        <section id="plans" className={cn(wrap, "scroll-mt-4 pt-20 sm:pt-28")}>
          <Heading>{say("Choose by how you trade")}</Heading>
          <Lead className="text-neutral-700">{say("Everything is free during the beta, and no card is needed. These prices start later, and only if you choose a plan.")}</Lead>
          <PlanCards className="mt-12" />
          <Start className="mt-8" />
          <p className="mt-5 text-xs leading-relaxed text-neutral-600">{say("News from official sources, such as the European Central Bank, is also free on their own websites.")}</p>
        </section>

        <section className={cn(wrap, "grid gap-10 py-20 sm:py-28 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-20")}>
          <Heading>{say("Common questions")}</Heading>
          <div>
            <div className="divide-y divide-neutral-300 border-y border-neutral-300">
              {faq.map(([q, a]) => (
                <details key={q} className="group">
                  <summary className={cn("flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 rounded py-4 text-lg font-semibold [&::-webkit-details-marker]:hidden", focus)}>{q}<ChevronDown className="h-5 w-5 shrink-0 transition-transform group-open:rotate-180" aria-hidden /></summary>
                  <p className="max-w-[65ch] pb-5 leading-relaxed text-neutral-700">{a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>
      </main>

      <footer className={NAVY}>
        <div className="chess-bg [--sq:160px]"><div className={cn(wrap, "grid items-center gap-x-10 gap-y-14 pb-28 pt-20 sm:pb-40 sm:pt-28 lg:grid-cols-[minmax(0,6fr)_minmax(0,6fr)]")}>
          <div>
          <p className="max-w-[14ch] text-balance font-name text-5xl font-bold leading-[1.04] sm:text-7xl xl:text-[5.25rem]">{say("Your real opponent isn’t the market")}</p>
          <Lead className="text-white/85">{say("It’s greed, fear and revenge. See how they play in your own trades.")}</Lead>
          <div className="mt-9 flex flex-wrap gap-3"><Start /><Example /></div>
          </div>
          <OpponentBoard />
        </div></div>
        <div className={cn(wrap, "text-sm text-white/75")}><div className="space-y-5 border-t border-white/15 py-8">
          <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-4">
            <Logo size={28} className="text-brand-cream" />
            <nav className="flex flex-wrap gap-x-5">
              {[["strategy-guide", say("Strategies")], ["library", say("Research library")], ["about", say("About")], ["privacy", say("Privacy")], ["terms", say("Terms")]].map(([to, label]) => <a key={to} href={`${base}/${to}`} className="inline-flex min-h-10 items-center hover:text-white hover:underline">{label}</a>)}
              {contactEmail && <a href={`mailto:${contactEmail}`} className="inline-flex min-h-10 items-center hover:text-white hover:underline">{say("Contact us")}</a>}
            </nav>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-2 text-xs leading-relaxed">
            <p>{say("TraderBoard describes your past trades. It is for education only and is not financial advice.")}</p>
            <p>© {new Date().getFullYear()} {COMPANY}</p>
          </div>
        </div></div>
      </footer>
    </div>
  );
}
