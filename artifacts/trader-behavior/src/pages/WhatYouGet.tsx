import { useState } from "react";
import { BellOff, BellRing, BookOpen, Brain, CalendarDays, ChartCandlestick, ChevronDown, FileSpreadsheet, FileUp, HeartPulse, KeyRound, Languages, NotebookPen, PenLine, Receipt, ShieldCheck, Target, Trash2, Users, Wallet, ZoomIn, type LucideIcon } from "lucide-react";
import { ForexWelcome } from "@/components/ForexWelcome";
import { focus, Foot, Heading, Lead, StartOrLook, useFront, wrap } from "@/components/Front";
import { MARK_MOOD, WEEK } from "@/components/HeroFigures";
import { Stage } from "@/components/HeroLight";
import { HeroTop } from "@/components/HeroTop";
import { LineBanners } from "@/components/LineBanners";
import { OpponentBoard } from "@/components/OpponentBoard";
import { PRICES } from "@/components/PlanCards";
import { TryStrategy } from "@/components/TryStrategy";
import { MoveMark, VolumeBoard } from "@/components/VolumeBoard";
import { say } from "@/lib/say";
import { cn } from "@/lib/utils";

const base = import.meta.env.BASE_URL.replace(/\/$/, "");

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
/** The top of the page: pictures of the example account's pages (public/landing, 1050 by 600 pixels of the page at double size), one at a time. Take them again when those pages change.
    The last four numbers place the gold ring, in percent of the picture: left, top, width, height. A press looks closer at it. */
function Inside() {
  const [shown, setShown] = useState(() => Math.max(0, TABS.findIndex(t => location.hash === `#tab-${t}`))), [near, setNear] = useState(false);
  const views = [
    [NotebookPen, "review", say("A review ready for you"), say("Pick a week, a month or your own dates, and read what went well and what to work on next."), 66.6, 36.6, 31.6, 41.4],
    [CalendarDays, "calendar", say("Your best and toughest days"), say("Every day of your year in green or red, so you can see when you trade at your best."), 66.4, 23.8, 16, 14.2],
    [Wallet, "result", say("Your real result"), say("What is left after every fee, by day, coin and habit, in riyals, dollars or another currency."), 82, 30.4, 16.4, 14.6],
    [BookOpen, "library", say("Built on research"), say("Every habit we measure comes from published studies. Look them up yourself, among more than 1,300 works."), 66.6, 74.6, 31.8, 17.6],
  ] as const;
  const [, id, title, text, left, top, width, height] = views[shown];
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
      <StartOrLook className="mt-9" />
    </div></Stage>
  );
}

/** What exactly TraderBoard gives, opened from the top line of the landing page: its own pages in pictures, the whole list, and a few things to try. */
export default function WhatYouGet() {
  useFront(`TraderBoard Beta: ${say("What you get")}`);
  const bring = [
    [FileUp, say("Upload a file from Binance, Bybit, OKX, KuCoin, Bitget or MetaTrader.")],
    [KeyRound, say("Or connect your exchange with a read-only key.")],
    [PenLine, say("Or add trades by hand.")],
    [Languages, `${say("In your language")}: ${say("Arabic, English, Turkish, Spanish, Chinese, Russian and Korean.")}`],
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
    [say("How do I get in?"), say("Join the list, and we’ll email you when your place is ready. With an invite code from a member you come straight in.")],
    [say("What does it cost?"), say("It’s free during the beta. After that you choose a plan: {a}, {b} or {c} a month, in US dollars.", { a, b, c })],
  ];

  return (
    <div className="min-h-screen overflow-x-clip bg-white text-brand">
      <HeroTop />
      <main className="pb-0!">
        <Inside />
        <section id="everything" className={cn(wrap, "py-20 sm:py-28")}>
          <div className="grid gap-x-20 gap-y-14 lg:grid-cols-2">
            <Lines title={say("Bring your trades")} lines={[...bring]} />
            <Lines title={say("See your results")} lines={[...results]} />
            <Lines title={say("Know your habits")} lines={[...habits]} />
            <Lines title={say("Your trades stay yours")} lines={[...trust]} />
          </div>
          <p className="mt-10 max-w-[70ch] text-neutral-700">{say("Everything here is open during the beta. Later, it depends on the plan you choose.")} <a href={`${base}/#plans`} className={cn("rounded font-semibold underline underline-offset-4 hover:no-underline", focus)}>{say("See the plans")}</a></p>
        </section>

        <section id="strategies" className="scroll-mt-4 bg-[#F6F3EC] py-20 sm:py-28">
          <div className={wrap}>
            <Heading>{say("You choose the strategy. We remind you of it.")}</Heading>
            <Lead className="text-neutral-700">{say("No signals, and never what to buy. Just a kind word when a trade drifts from your own rules.")}</Lead>
            <div className="mt-12"><TryStrategy /></div>
            <p className="mt-10 text-neutral-700">{say("Every strategy comes with the books and studies behind it.")} <a href={`${base}/strategy-guide`} className={cn("rounded font-semibold underline underline-offset-4 hover:no-underline", focus)}>{say("Read how each one works")}</a></p>
          </div>
        </section>

        <Review />

        <section id="lines" className="scroll-mt-4 bg-[#F6F3EC] py-20 sm:py-28">
          <div className={wrap}>
            <Heading>{say("Find the line that speaks to you")}</Heading>
            <Lead className="text-neutral-700">{say("Save it, share it, or keep it beside your screen.")}</Lead>
          </div>
          <LineBanners />
        </section>

        <ForexWelcome />

        <section id="questions" className={cn(wrap, "grid gap-10 py-20 sm:py-28 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-20")}>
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

      <section className="dark bg-brand text-white">
        <div className="chess-bg [--sq:160px]"><div className={cn(wrap, "grid items-center gap-x-10 gap-y-14 pb-28 pt-20 sm:pb-40 sm:pt-28 lg:grid-cols-[minmax(0,6fr)_minmax(0,6fr)]")}>
          <div>
          <p className="max-w-[14ch] text-balance font-name text-5xl font-bold leading-[1.04] sm:text-7xl xl:text-[5.25rem]">{say("Your real opponent isn’t the market")}</p>
          <Lead className="text-white/85">{say("It’s greed, fear and revenge. See how they play in your own trades.")}</Lead>
          <StartOrLook className="mt-9" />
          </div>
          <OpponentBoard />
        </div></div>
      </section>
      <Foot />
    </div>
  );
}
