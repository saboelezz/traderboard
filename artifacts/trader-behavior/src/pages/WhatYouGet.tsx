import { useState } from "react";
import { BellRing, BookOpen, Brain, CalendarDays, ChartCandlestick, FileSpreadsheet, FileUp, HeartPulse, KeyRound, Languages, NotebookPen, PenLine, Receipt, Target, Wallet, ZoomIn } from "lucide-react";
import { ForexWelcome } from "@/components/ForexWelcome";
import { focus, Foot, Heading, Lead, Lines, OrNews, StartOrLook, useFront, wrap } from "@/components/Front";
import { MARK_MOOD, WEEK } from "@/components/HeroFigures";
import { Stage } from "@/components/HeroLight";
import { HeroTop } from "@/components/HeroTop";
import { LineBanners } from "@/components/LineBanners";
import { OpponentBoard } from "@/components/OpponentBoard";
import { PagePicture } from "@/components/PagePicture";
import { Questions, Trust } from "@/components/Questions";
import { TryStrategy } from "@/components/TryStrategy";
import { MoveMark, VolumeBoard } from "@/components/VolumeBoard";
import { linkTo } from "@/lib/address";
import { say } from "@/lib/say";
import { cn } from "@/lib/utils";

/** A trader's week, marked like a game of chess. Press a move to see it on the board. */
function Review() {
  const [active, setActive] = useState(2);
  const moves = WEEK.map(([mark, ...told]) => [mark, ...told.map(text => say(text))] as const);
  return (
    <Stage id="review" mood={MARK_MOOD[moves[active][0]]} className="py-20 sm:py-32"><div className={wrap}>
    <Heading>{say("Review your trades like a chess player reviews a game")}</Heading>
    <Lead className="text-white/90">{say("The market is your board, and every trade is a move.")}</Lead>
    <figure className="mt-12 grid items-center gap-10 lg:grid-cols-[minmax(0,6fr)_minmax(0,6fr)] lg:gap-16">
      <VolumeBoard active={active} className="mx-auto max-w-xl" />
      <div>
        <ol className="divide-y divide-white/15">
          {moves.map(([mark, text, verdict, why], i) => (
            <li key={text}>
              <button type="button" aria-expanded={i === active} onClick={() => setActive(i)} className={cn("flex w-full items-start gap-4 rounded-lg py-5 text-start transition-opacity", focus, i !== active && "opacity-80 hover:opacity-100")}>
                <MoveMark mark={mark} />
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-baseline justify-between gap-x-4"><span className="text-xl font-semibold leading-snug">{text}</span><span className="text-sm text-white/90">{verdict}</span></span>
                  {i === active && <span className="mt-1.5 block leading-relaxed text-white/90">{why}</span>}
                </span>
              </button>
            </li>
          ))}
        </ol>
        <figcaption className="mt-6 text-sm text-white/90">{say("An example with invented numbers. Each square shows sold × bought, and the outlined ones were the busiest.")}</figcaption>
      </div>
    </figure>
    </div></Stage>
  );
}

const TABS = ["review", "calendar", "result", "library"], TINTS = ["#2b8fae", "#c9404c", "#1f9d78", "#f0682c"];
/** The top of the page: pictures of the example account's pages, one at a time. A press looks closer at what the ring shows. */
function Inside() {
  const [shown, setShown] = useState(() => Math.max(0, TABS.findIndex(t => location.hash === `#tab-${t}`))), [near, setNear] = useState(false);
  const views = [
    [NotebookPen, "review", say("A review ready for you"), say("Pick a week, a month or your own dates, and read what went well and what to work on next.")],
    [CalendarDays, "calendar", say("Your best and toughest days"), say("Every day of your year by its result, so you can see when you trade at your best.")],
    [Wallet, "result", say("Your real result"), say("What is left after every fee, by day, coin and habit, in riyals, dollars or another currency.")],
    [BookOpen, "library", say("Built on research"), say("Every habit we measure comes from published studies. Look them up yourself, among more than 1,300 works.")],
  ] as const;
  const [, id, title, text] = views[shown];
  return (
    <Stage id="inside" mood={TINTS[shown]} className="-mt-[4.75rem] pb-20 pt-[4.75rem] sm:pb-28"><div className={wrap}>
      <h1 className="max-w-[20ch] pt-6 text-balance font-name text-[2.6rem] font-bold leading-[1.05] sm:pt-12 sm:text-6xl lg:text-7xl">{say("Everything your trades can tell you")}</h1>
      <Lead className="text-white/90">{say("These are real pages of TraderBoard, from the example account. Choose one, and press the picture to look closer.")}</Lead>
      <div className="mt-10">
      <div role="tablist" aria-label={say("What you get")} className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        {views.map(([Icon, id, title], i) => (
          <button key={id} type="button" role="tab" id={`tab-${id}`} aria-controls="picture" aria-selected={i === shown} style={i === shown ? { background: `color-mix(in srgb, ${TINTS[i]} 62%, #0f1c37)` } : undefined} onClick={() => { setShown(i); setNear(false); }} className={cn("flex min-h-14 scroll-mt-10 items-center gap-3 rounded-xl px-4 text-start font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white", i === shown ? "text-white" : "bg-white/10 text-white hover:bg-white/20")}>
            <Icon className="h-5 w-5 shrink-0" aria-hidden />{title}
          </button>
        ))}
      </div>
      <figure id="picture" role="tabpanel" aria-labelledby={`tab-${id}`} className="mt-6">
        <figcaption className="max-w-[70ch] text-lg text-white/90">{text}</figcaption>
        <div dir="ltr" className="mt-6">
          <button type="button" aria-pressed={near} onClick={() => setNear(!near)} className={cn("relative block w-full overflow-hidden rounded-xl text-start shadow-2xl sm:rounded-2xl", near ? "cursor-zoom-out" : "cursor-zoom-in", focus)}>
            <PagePicture id={id} alt={`${title}. ${say("Example")}`} near={near} />
            <span className="absolute bottom-3 left-3 inline-flex min-h-11 items-center gap-2 rounded-full bg-brand px-4 text-sm font-semibold text-white dark:ring-1 dark:ring-white/30 sm:bottom-5 sm:left-5"><ZoomIn className="h-4 w-4" aria-hidden />{say("Look closer")}</span>
          </button>
        </div>
      </figure>
      </div>
      <StartOrLook className="mt-9" />
    </div></Stage>
  );
}

/** What exactly TraderBoard gives, opened from the top line of the landing page: its own pages in pictures, the whole list, and a few things to try. */
export default function WhatYouGet() {
  useFront(`TraderBoard Beta: ${say("What you get")}`, [say("Your result after fees, and a calendar of every day"), say("Your habits, and what each one cost you"), say("Your strategy with kind reminders, and tests of your own rules")].join(" · "));
  const bring = [
    [FileUp, say("Upload a file from Binance, Bybit, OKX, KuCoin, Bitget or MetaTrader.")],
    [KeyRound, say("Or connect your exchange with a read-only key.")],
    [PenLine, say("Or add trades by hand.")],
    [Languages, `${say("In your language")}: ${say("Arabic, English, Turkish, Spanish, Portuguese, French, Chinese and Korean.")}`],
  ] as const;
  const results = [
    [Wallet, say("Your result after fees, and a calendar of every day")],
    [Receipt, say("P&L and cash flow statements, with your own costs")],
    [ChartCandlestick, say("Every trade with its chart, best point and worst point")],
    [FileSpreadsheet, say("Reports you build yourself, for Excel or print")],
  ] as const;
  const habits = [
    [HeartPulse, say("Your habits, and what each one cost you")],
    [Brain, say("A short daily check-in on mood and sleep")],
    [Target, say("Your strategy with kind reminders, and tests of your own rules")],
    [BellRing, say("Phone alerts about your own habits")],
  ] as const;

  return (
    <div className="min-h-screen overflow-x-clip bg-white text-brand dark:bg-background dark:text-foreground">
      <HeroTop />
      <main className="pb-0!">
        <Inside />
        <section id="everything" className={cn(wrap, "py-20 sm:py-28")}>
          <div className="grid gap-x-20 gap-y-14 lg:grid-cols-2">
            <Lines title={say("Bring your trades")} lines={[...bring]} />
            <Lines title={say("See your results")} lines={[...results]} />
            <Lines title={say("Know your habits")} lines={[...habits]} />
            <Trust />
          </div>
          <p className="mt-10 max-w-[70ch] text-neutral-700 dark:text-muted-foreground">{say("Everything here is open during the beta. Later, it depends on the plan you choose.")} <a href={linkTo("/#plans")} className={cn("rounded font-semibold underline underline-offset-4 hover:no-underline", focus)}>{say("See the plans")}</a></p>
        </section>

        <section id="strategies" className="scroll-mt-4 bg-[#F6F3EC] py-20 dark:bg-card sm:py-28">
          <div className={wrap}>
            <Heading>{say("You choose the strategy. We remind you of it.")}</Heading>
            <Lead className="text-neutral-700 dark:text-muted-foreground">{say("No signals, and never what to buy. Just a kind word when a trade drifts from your own rules.")}</Lead>
            <div className="mt-12"><TryStrategy /></div>
            <p className="mt-10 text-neutral-700 dark:text-muted-foreground">{say("Every strategy comes with the books and studies behind it.")} <a href={linkTo("/strategy-guide")} className={cn("rounded font-semibold underline underline-offset-4 hover:no-underline", focus)}>{say("Read how each one works")}</a></p>
          </div>
        </section>

        <Review />

        <section id="lines" className="scroll-mt-4 bg-[#F6F3EC] py-20 dark:bg-card sm:py-28">
          <div className={wrap}>
            <Heading>{say("Find the line that speaks to you")}</Heading>
            <Lead className="text-neutral-700 dark:text-muted-foreground">{say("Save it, share it, or keep it beside your screen.")}</Lead>
          </div>
          <LineBanners />
        </section>

        <ForexWelcome />

        <section id="questions" className={cn(wrap, "grid gap-10 py-20 sm:py-28 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-20")}>
          <Heading>{say("Common questions")}</Heading>
          <Questions className="self-start" />
        </section>
      </main>

      <section className="dark bg-brand text-white">
        <div className="chess-bg [--sq:160px]"><div className={cn(wrap, "grid items-center gap-x-10 gap-y-14 pb-28 pt-20 sm:pb-40 sm:pt-28 lg:grid-cols-[minmax(0,6fr)_minmax(0,6fr)]")}>
          <div>
          <p className="max-w-[14ch] text-balance font-name text-5xl font-bold leading-[1.04] sm:text-7xl xl:text-[5.25rem]">{say("Your real opponent isn’t the market")}</p>
          <Lead className="text-white/85">{say("It’s greed, fear and revenge. See how they play in your own trades.")}</Lead>
          <StartOrLook className="mt-9" />
          <OrNews className="mt-9" />
          </div>
          <OpponentBoard />
        </div></div>
      </section>
      <Foot />
    </div>
  );
}
