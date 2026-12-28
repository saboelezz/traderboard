import { COMPANY } from "@/lib/company";
import { useEffect, useState, type ReactNode } from "react";
import { BellOff, BookOpen, CalendarDays, Check, ChevronDown, FileUp, KeyRound, Languages, NotebookPen, PenLine, ShieldCheck, Trash2, Users, Wallet, type LucideIcon } from "lucide-react";
import { HabitBoard } from "@/components/HabitBoard";
import { Logo, Rook } from "@/components/Logo";
import { TryStrategy } from "@/components/TryStrategy";
import { Button } from "@/components/ui/button";
import { MoveMark, VolumeBoard, type Mark } from "@/components/VolumeBoard";
import { LanguageMenu } from "@/components/Languages";
import { useI18n } from "@/lib/i18n";
import { enterExample } from "@/lib/example";
import { contactEmail } from "@/lib/runtime-config";
import { say } from "@/lib/say";
import { cn } from "@/lib/utils";

const base = import.meta.env.BASE_URL.replace(/\/$/, "");
const wrap = "mx-auto w-full max-w-[84rem] px-5 sm:px-8";
const NAVY = "dark bg-brand text-white";
const focus = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";
const big = "min-h-12 px-7 text-base";

const Start = ({ className }: { className?: string }) => <Button asChild className={cn(big, className)}><a href={`${base}/sign-up`}>{say("Start free")}</a></Button>;
const Example = () => <Button variant="outline" className={big} onClick={enterExample}>{say("See an example account")}</Button>;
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
    ["!", say("Followed the plan"), say("Good move"), say("Calm. You waited for your price, and kept your limit.")],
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
        <figcaption className="mt-6 text-sm text-white/65">{say("An example with invented numbers: sold × bought in each square. The outlined squares were the busiest.")}</figcaption>
      </div>
    </figure>
  );
}

/** Pictures of the example account's pages (public/landing, 1050 by 600 pixels of the page at double size), one at a time. Take them again when those pages change. */
function Inside() {
  const [shown, setShown] = useState(0);
  const views = [
    [CalendarDays, "calendar", say("Your best and toughest days"), say("A P&L calendar that shows when you trade well and when you don't.")],
    [Wallet, "result", say("Your real result"), say("Profit after fees, by day, coin and strategy, in riyals, dollars and other currencies.")],
    [NotebookPen, "review", say("A review ready for you"), say("Pick a week, a month or your own dates and read what went well and what to improve.")],
    [BookOpen, "library", say("Built on research"), say("The habits come from published studies. The library has more than 1,300 works you can look up.")],
  ] as const;
  return (
    <div className="mt-12">
      <div role="tablist" aria-label={say("What you get")} className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        {views.map(([Icon, id, title], i) => (
          <button key={id} type="button" role="tab" id={`tab-${id}`} aria-controls="inside" aria-selected={i === shown} onClick={() => setShown(i)} className={cn("flex min-h-14 items-center gap-3 rounded-xl px-4 text-start font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand", i === shown ? "bg-brand text-white" : "bg-[#F6F3EC] hover:bg-[#ECE6D9]")}>
            <Icon className="h-5 w-5 shrink-0" aria-hidden />{title}
          </button>
        ))}
      </div>
      <figure id="inside" role="tabpanel" aria-labelledby={`tab-${views[shown][1]}`} className="mt-6">
        <figcaption className="max-w-[70ch] text-lg text-neutral-700">{views[shown][3]}</figcaption>
        <div className="mt-5 overflow-hidden rounded-2xl border border-neutral-300 shadow-[0_40px_70px_-50px_rgb(21_41_79/.6)]">
          <img src={`${base}/landing/${views[shown][1]}.webp`} alt={`${views[shown][2]}. ${say("Example")}`} width={2100} height={1200} loading="lazy" decoding="async" className="block h-auto w-full" />
        </div>
      </figure>
    </div>
  );
}

/** The first page a visitor sees. It lets them try what TraderBoard does: feelings on a board, their strategy, their moves. Navy, ivory and gold; green and red are kept for money. */
export default function Landing() {
  const { t } = useI18n();
  useEffect(() => { document.title = `TraderBoard: ${say("Stop losing to your emotions")}`; return () => { document.title = "TraderBoard"; }; }, [t]);

  const bring = [
    [FileUp, say("Upload a file from Binance, Bybit, OKX, KuCoin, Bitget or MetaTrader.")],
    [KeyRound, say("Or connect your exchange with a read-only key.")],
    [PenLine, say("Or add trades by hand.")],
    [Languages, `${say("In your language")}: ${say("Arabic, English, Turkish, Spanish, Chinese, Russian and Korean.")}`],
  ] as const;
  const trust = [
    [ShieldCheck, say("Connections are read-only. A key that can withdraw money is refused.")],
    [Users, say("Other users can't see your trades.")],
    [Trash2, say("Delete your account and all your data at any time.")],
    [BellOff, say("No trading signals and no advice to buy or sell.")],
  ] as const;
  const faq = [
    [say("Will it tell me what to buy?"), say("No. TraderBoard looks only at trades you already made. It never gives signals or advice.")],
    [say("Is it only for crypto?"), say("No. It also reads MetaTrader 4 and 5 reports, and you can add any trade by hand.")],
    [say("How many trades do I need?"), say("You see your results from the first trade. Habits need more trades to be clear, and TraderBoard tells you when there aren't enough yet.")],
    [say("Do I have to connect my exchange?"), say("No. You can upload a file instead. If you do connect, use a read-only key. We never ask for your exchange password.")],
    [say("What does it cost?"), say("It's free during early access. After that, one plan with everything included costs 49 SAR a month.")],
  ];

  return (
    <div className="min-h-screen overflow-x-clip bg-white text-brand">
      <div className={NAVY}>
        <header className={cn(wrap, "flex flex-wrap items-center justify-between gap-3 py-4")}>
          <Logo size={36} className="text-brand-cream" />
          <nav className="flex items-center gap-1 sm:gap-3">
            <LanguageMenu />
            <Button asChild variant="outline" className="min-h-10"><a href={`${base}/sign-in`}>{say("Sign in")}</a></Button>
          </nav>
        </header>
        <section className={cn(wrap, "grid items-center gap-x-10 gap-y-10 pb-14 pt-6 lg:min-h-[min(calc(100svh-4.25rem),54rem)] lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:pb-10 lg:pt-0")}>
          <div>
            <h1 className="max-w-[12ch] text-balance font-name text-5xl font-bold leading-[1.02] sm:text-7xl xl:text-[5.75rem]">{say("Stop losing to your emotions")}</h1>
            <p className="mt-6 max-w-[40ch] text-pretty text-lg leading-relaxed text-white/85 sm:text-xl">{say("Choose your strategy. TraderBoard shows where you keep to it, and where your feelings take over.")}</p>
            <div className="mt-8 flex flex-wrap gap-3"><Start /><Example /></div>
            <p className="mt-5 text-sm text-white/70">{say("Free during early access. No trading signals.")}</p>
          </div>
          <HabitBoard />
        </section>
      </div>

      <main>
        <section id="strategies" className="scroll-mt-4 bg-[#F6F3EC] py-20 sm:py-28">
          <div className={wrap}>
            <Heading>{say("You choose the strategy. We remind you of it.")}</Heading>
            <Lead className="text-neutral-700">{say("Never a signal, never what to buy. Only a kind word when a trade leaves your own rules.")}</Lead>
            <div className="mt-12"><TryStrategy /></div>
            <p className="mt-10 text-neutral-700">{say("Behind every strategy are books and studies you can look up.")} <a href={`${base}/strategy-guide`} className={cn("rounded font-semibold underline underline-offset-4 hover:no-underline", focus)}>{say("Read how each one works")}</a></p>
          </div>
        </section>

        <section className={cn(NAVY, "py-20 sm:py-32")}>
          <div className={wrap}>
            <Heading>{say("Review your trades like a chess player reviews a game")}</Heading>
            <Review />
          </div>
        </section>

        <section className={cn(wrap, "py-20 sm:py-32")}>
          <Heading>{say("Your trades already know the answers")}</Heading>
          <Inside />
        </section>

        <section id="how" className="scroll-mt-4 bg-[#F6F3EC] py-20 sm:py-28">
          <div className={cn(wrap, "grid gap-14 lg:grid-cols-2 lg:gap-20")}>
            <Lines title={say("Bring your trades")} lines={[...bring]} />
            <Lines title={say("Your trades stay yours")} lines={[...trust]} />
          </div>
        </section>

        <section className={cn(wrap, "grid gap-14 py-20 sm:py-28 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-20")}>
          <div className={cn(NAVY, "self-start rounded-3xl p-8 sm:p-10")}>
            <h2 className="text-lg font-semibold">{say("One plan. Everything included.")}</h2>
            <p className="mt-5 flex flex-wrap items-baseline gap-x-3"><bdi dir="ltr" className="font-name text-8xl font-bold leading-none">49</bdi><span className="text-white/80">{say("SAR a month")}</span></p>
            <p className="mt-6 flex gap-2.5 leading-relaxed"><Check className="mt-1 h-4 w-4 shrink-0 text-emerald-400" aria-hidden />{say("Paid plans haven't started yet. Everything is free during early access.")}</p>
            <Start className="mt-7 w-full" />
            <p className="mt-5 text-xs leading-relaxed text-white/70">{say("The official news in TraderBoard, such as that of the European Central Bank, is also free on the sources' own websites.")}</p>
          </div>
          <div>
            <Heading>{say("Common questions")}</Heading>
            <div className="mt-8 divide-y divide-neutral-300 border-y border-neutral-300">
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
        <div className="chess-bg [--sq:160px]"><div className={cn(wrap, "flex items-end justify-between gap-16 pb-28 pt-20 sm:pb-40 sm:pt-32")}>
          <div>
          <p className="max-w-[14ch] text-balance font-name text-5xl font-bold leading-[1.04] sm:text-7xl lg:text-8xl">{say("Your real opponent isn’t the market")}</p>
          <Lead className="text-white/85">{say("It's greed, fear and revenge. See how they play, in your own trades.")}</Lead>
          <div className="mt-9 flex flex-wrap gap-3"><Start /><Example /></div>
          </div>
          <Rook className="hidden h-[27rem] lg:me-16 lg:block" />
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
