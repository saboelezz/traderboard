import { useRef, useState } from "react";
import { ArrowRight } from "lucide-react";
import { FirstMoves } from "@/components/FirstMoves";
import { focus, Foot, Heading, Lead, Start, StartOrLook, useFront, wrap } from "@/components/Front";
import { Hero } from "@/components/Hero";
import { useTurns } from "@/components/HeroLight";
import { HeroTop } from "@/components/HeroTop";
import { PagePicture } from "@/components/PagePicture";
import { PlaceBoard } from "@/components/PlaceBoard";
import { PlanCards } from "@/components/PlanCards";
import { Questions, Trust } from "@/components/Questions";
import { Services } from "@/components/Services";
import { linkTo } from "@/lib/address";
import { enterExample } from "@/lib/example";
import { LINES } from "@/lib/lines";
import { locale, percent, say } from "@/lib/say";
import { cn } from "@/lib/utils";

const quiet = "text-neutral-700 dark:text-muted-foreground", paper = "bg-[#F6F3EC] dark:bg-card";
/** Where trades can come from, by key or in a file (pages/Import.tsx). Kept left to right in Arabic too. */
const PLACES = "\u2066Binance, Bybit, OKX, KuCoin, Bitget, MetaTrader 4/5\u2069";

/** What studies found about traders and their feelings, where other sites show praise. Each number was checked in the summary of its own study, and none of them is a promise. */
function Measured() {
  const part = (n: number) => percent(n.toLocaleString(locale()));
  const found = [
    [part(16), say("After a losing morning, professional traders in Chicago were about {n} more likely to take extra risk in the afternoon than after a winning one.", { n: part(16) }), "Coval & Shumway, 2005"],
    ["80", say("{n} day traders wrote down their feelings every day for five weeks. Those who took gains and losses calmly had the better results.", { n: 80 }), "Lo, Repin & Steenbarger, 2005"],
    [part(11.4), say("In the 1990s, the US households that traded most earned {a} a year on their stocks. The average household earned {b}.", { a: part(11.4), b: part(16.4) }), "Barber & Odean, 2000"],
  ];
  return (
    <section id="measured" className={cn("py-14 sm:py-28", paper)}>
      <div className={cn(wrap, "grid grid-cols-[minmax(0,1fr)] gap-x-16 gap-y-8 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]")}>
        <div>
          <Heading>{say("It isn’t just you. It’s been measured.")}</Heading>
          <Lead className={quiet}>{say("Feelings move everyone’s trades, even the professionals’. TraderBoard shows you where they move yours.")}</Lead>
          <p className="mt-4 flex flex-wrap gap-x-7">{([["/habits", say("Trading habits")], ["/library", say("Research library")]] as const).map(([to, name]) => <a key={to} href={linkTo(to)} className={cn("inline-flex min-h-11 items-center gap-2 rounded font-semibold underline underline-offset-4 hover:no-underline", focus)}>{name}<ArrowRight className="h-4 w-4 rtl:-scale-x-100" aria-hidden /></a>)}</p>
        </div>
        {/* Three lines on a computer; on a phone a row to slide through, like the plans. */}
        <div className="plans-row"><ul className="gap-4 lg:divide-y lg:divide-brand/15 lg:border-y lg:border-brand/15 lg:dark:divide-border lg:dark:border-border">
          {found.map(([number, text, study]) => (
            <li key={study} className="grid content-start gap-x-8 gap-y-3 max-lg:rounded-2xl max-lg:border max-lg:border-current/20 max-lg:p-5 lg:grid-cols-[11rem_minmax(0,1fr)] lg:items-center lg:py-8">
              <bdi dir="ltr" className="font-name text-5xl font-bold leading-none rtl:text-right lg:text-6xl">{number}</bdi>
              <div><p className="text-lg leading-snug">{text}</p><p className={cn("mt-2 text-sm", quiet)}><bdi>{study}</bdi></p></div>
            </li>
          ))}
        </ul></div>
      </div>
    </section>
  );
}

/** What the pictures show, and what is said of each. */
const LOOKS = [
  ["dashboard", "Dashboard", "Your dashboard: each period on its own card."],
  ["calendar", "Calendar", "Your calendar: each day with its result."],
  ["result", "Your real result", "The gold ring marks what this trader’s habits cost."],
] as const;
/** Real pages in pictures, one flowing into the next until someone picks one, and the way into the examples: seeing them says more than any line about them. A picture is asked for when the one before it has come. */
function LookInside() {
  const [shown, setShown] = useState(0), [there, setThere] = useState(0), [play, setPlay] = useState(true), box = useRef<HTMLElement>(null);
  useTurns(box, play, 5000, () => setShown(i => (i + 1) % Math.max(there, 1)));
  return (
    <section id="look" className={cn(wrap, "grid grid-cols-[minmax(0,1fr)] items-center gap-x-14 gap-y-8 py-14 sm:py-28 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]")}>
      <div>
        <Heading>{say("Look inside before you join")}</Heading>
        <Lead className={quiet}>{say("Walk through a full account with invented trades.")} {say("The examples are open to everyone, no sign-up needed.")}</Lead>
        <StartOrLook light start="hidden" className="mt-7" />
      </div>
      <figure ref={box} className="min-w-0">
        <button type="button" onClick={() => enterExample()} className={cn("relative grid w-full overflow-hidden rounded-xl border border-brand/20 text-start shadow-2xl dark:border-border sm:rounded-2xl", focus)}>
          {LOOKS.map(([id, name], i) => (i <= there || i === shown) && <span key={id} data-on={i === shown || undefined} aria-hidden={i !== shown} className="look-scene"><PagePicture id={id} alt={say(name)} onThere={() => setThere(n => Math.max(n, i + 1))} /></span>)}
          <span className="absolute bottom-3 left-3 z-2 inline-flex min-h-11 items-center gap-2 rounded-full bg-brand px-4 text-sm font-semibold text-white dark:ring-1 dark:ring-white/30 sm:bottom-5 sm:left-5">{say("See the crypto example")}<ArrowRight className="h-4 w-4 rtl:-scale-x-100" aria-hidden /></span>
        </button>
        <figcaption className={cn("mt-4 grid text-sm leading-relaxed", quiet)}>{LOOKS.map(([id, , says], i) => <span key={id} data-on={i === shown || undefined} aria-hidden={i !== shown} className="look-scene">{say("A real page, from the crypto example.")} {say(says)}</span>)}</figcaption>
        <div className="mt-3 flex flex-wrap gap-2">
          {LOOKS.map(([id, name], i) => <button key={id} type="button" aria-pressed={i === shown} onClick={() => { setPlay(false); setShown(i); }} className={cn("min-h-11 rounded-full border px-4 text-sm font-semibold transition-colors", focus, i === shown ? "border-brand bg-brand text-white dark:border-white/40" : "border-brand/25 hover:bg-brand/5 dark:border-border dark:hover:bg-muted")}>{say(name)}</button>)}
        </div>
      </figure>
      {/* A computer has this button in the top line all the time. */}
      <Start className="w-full sm:w-auto sm:justify-self-start lg:hidden" />
    </section>
  );
}

/** The first page a visitor sees, in the order a stranger asks: what it is, why it matters, what it does, how it looks inside, how to begin, what it costs, whether it is safe, and how to get in. The whole list is on WhatYouGet.tsx. */
export default function Landing() {
  const kind = say("A trading journal for crypto, forex and gold");
  useFront(`TraderBoard Beta: ${kind}`, `${kind} · ${say("TraderBoard turns your trading history into one clear picture: which trades followed your plan, and what your feelings did to the rest.")}`);
  // Someone who followed a shared banner reads its line first.
  const shared = LINES.find(l => l.id === new URLSearchParams(location.search).get("line"));
  return (
    <div className="min-h-screen overflow-x-clip bg-white text-brand dark:bg-background dark:text-foreground">
      <HeroTop />
      <Hero shared={shared} kind={kind} start={<>
        <Start className="w-full sm:w-auto" />
        <p className="mt-2.5 text-sm text-white/90">{say("By invitation, and free during the beta.")}</p>
      </>} actions={<>
        <StartOrLook start="max-lg:hidden" className="mt-6" />
        <p className="mt-4 text-sm text-white/90 max-lg:hidden">{say("By invitation, and free during the beta. No card, no trading signals.")}</p>
        <p className="mt-4 text-sm text-white/90 lg:hidden">{say("The examples are open to everyone, no sign-up needed.")}</p>
        <p className="mt-2 text-sm text-white/90">{say("Works with {names}.", { names: PLACES })}</p>
      </>} />
      <main className="pb-0!">
        <Measured />
        <Services />
        <LookInside />
        <FirstMoves />
        <section id="plans" className={cn(wrap, "py-20 sm:py-28")}>
          <Heading>{say("Choose by how you trade")}</Heading>
          <Lead className={quiet}>{say("Everything is free during the beta, and no card is needed. These prices start later, and only if you choose a plan.")}</Lead>
          <PlanCards className="plans-row mt-12" />
          <Start className="mt-8" />
          <p className="mt-5 text-xs leading-relaxed text-neutral-600 dark:text-muted-foreground">{say("News from official sources, such as the European Central Bank, is also free on their own websites.")}</p>
        </section>
        <section id="questions" className={cn("py-14 sm:py-28", paper)}>
          <div className={cn(wrap, "grid gap-x-20 gap-y-14 lg:grid-cols-2")}>
            <Trust />
            <div>
              <Heading className="lg:text-5xl">{say("Common questions")}</Heading>
              <Questions className="mt-7" />
            </div>
          </div>
        </section>
        <PlaceBoard />
      </main>
      <Foot />
    </div>
  );
}
