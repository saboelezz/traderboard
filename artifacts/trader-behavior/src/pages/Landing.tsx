import { COMPANY } from "@/lib/company";
import { useEffect, type ReactNode } from "react";
import { Bell, BookOpen, Brain, CalendarDays, Check, ChevronDown, FileUp, KeyRound, Languages, LineChart, NotebookPen, ShieldCheck, Trash2, Users, Wallet } from "lucide-react";
import { Logo } from "@/components/Logo";
import { MoveMark, VolumeBoard, type Mark } from "@/components/VolumeBoard";
import { LanguageMenu } from "@/components/Languages";
import { useI18n } from "@/lib/i18n";
import { enterExample } from "@/lib/example";
import { contactEmail } from "@/lib/runtime-config";
import { say } from "@/lib/say";
import { cn } from "@/lib/utils";

const base = import.meta.env.BASE_URL.replace(/\/$/, "");
const wrap = "mx-auto w-full max-w-6xl px-5 sm:px-8";
const focus = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2";

function Start({ onDark = false, className }: { onDark?: boolean; className?: string }) {
  return <a href={`${base}/sign-up`} className={cn("inline-flex min-h-12 items-center justify-center rounded-xl px-6 py-3 text-base font-semibold transition-colors", focus, onDark ? "bg-brand-cream text-brand hover:bg-white focus-visible:ring-white focus-visible:ring-offset-black" : "bg-brand text-white hover:bg-neutral-800 focus-visible:ring-brand", className)}>{say("Start free")}</a>;
}

/** Results of an invented month, -3 (big loss) to 3 (big profit); 0 is a day without trades. */
const DAYS = [1, 2, -1, 0, 1, -2, -3, 1, 0, 2, 1, -1, 3, 1, 0, -1, -3, -2, 1, 2, 1, 0, 1, 2, -1, 1, 3, 2];
const SHADE: Record<string, string> = { "-3": "bg-red-600", "-2": "bg-red-600/70", "-1": "bg-red-600/40", "0": "bg-neutral-200", "1": "bg-emerald-600/40", "2": "bg-emerald-600/70", "3": "bg-emerald-600" };

/** What a report looks like, with invented numbers that are marked as an example. */
function ExampleReport() {
  return (
    <figure className="w-full max-w-md rounded-2xl bg-white p-5 text-brand shadow-2xl sm:p-6">
      <figcaption className="flex items-center justify-between gap-3 text-xs text-neutral-600">
        <span className="font-semibold">{say("Your habit this month")}</span>
        <span className="rounded-full border border-neutral-300 px-2 py-0.5">{say("Example")}</span>
      </figcaption>
      <p className="mt-4 text-xl font-bold leading-snug">{say("Bigger trades after a loss")}</p>
      <div className="mt-3 flex flex-wrap items-end gap-x-6 gap-y-2">
        <div>
          <bdi dir="ltr" className="block text-4xl font-bold tabular-nums text-red-600">$&nbsp;1,240</bdi>
          <span className="text-xs text-neutral-600">{say("lost to this habit")}</span>
        </div>
        <div>
          <bdi dir="ltr" className="block text-2xl font-bold tabular-nums">14</bdi>
          <span className="text-xs text-neutral-600">{say("times")}</span>
        </div>
      </div>
      <p className="mt-4 rounded-lg bg-[#F6F3EC] px-3 py-2.5 text-sm leading-relaxed text-neutral-800">{say("After a loss, your next trade was usually bigger, and it usually lost too.")}</p>
      <div aria-hidden className="mt-5 grid grid-cols-7 gap-1.5">{DAYS.map((d, i) => <span key={i} className={cn("h-6 rounded", SHADE[d])} />)}</div>
      <div className="mt-3 flex gap-4 text-xs text-neutral-600">
        <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-emerald-600" />{say("Profit days")}</span>
        <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-red-600" />{say("Loss days")}</span>
      </div>
    </figure>
  );
}

const Heading = ({ children }: { children: ReactNode }) => <h2 className="max-w-3xl text-balance text-3xl font-bold leading-tight tracking-tight sm:text-4xl">{children}</h2>;

/** The first page a visitor sees: what TraderBoard does, how, and what it costs. Navy, white and a cream button; green and red are kept for money. */
export default function Landing() {
  const { t } = useI18n();
  useEffect(() => { document.title = `TraderBoard: ${say("Stop losing to your emotions")}`; return () => { document.title = "TraderBoard"; }; }, [t]);

  const moves: [Mark, string, string][] = [
    ["!", say("Followed the plan"), say("Good move")],
    ["??", say("Bought the top in excitement"), say("Blunder")],
    ["??", say("Doubled the size after a loss"), say("Blunder")],
    ["?", say("Sold the bottom in fear"), say("Lesson")],
    ["!!", say("Waited, then kept the plan"), say("Best move")],
  ];
  const sides = [
    [LineChart, say("The analysis: what happened"), say("Your real profit after fees, and which coins, days and strategies made or lost it.")],
    [Brain, say("The behavior: why it happened"), say("The habits behind those results, such as trading bigger after a loss, and what each one cost you.")],
  ] as const;
  const questions = [
    [say("Do you trade bigger after a loss?"), say("See how often it happens and what it cost you.")],
    [say("Do you hold losing trades too long?"), say("Compare how long you keep your losers and your winners.")],
    [say("Do busy days hurt your results?"), say("Put your busiest days next to your calm ones.")],
    [say("Would a rule have helped?"), say("Test it on your own past trades before you commit to it.")],
  ];
  const steps = [
    [FileUp, say("Bring your trades"), say("Upload a file from Binance, Bybit, OKX, KuCoin, Bitget or MetaTrader, connect with a read-only key, or add trades by hand.")],
    [LineChart, say("See your habits"), say("TraderBoard checks your trades for seven costly habits and shows what each one cost you.")],
    [Bell, say("Catch them next time"), say("Reviews and phone alerts tell you when an old habit is coming back.")],
  ] as const;
  const benefits = [
    [Wallet, say("Your real result"), say("Profit after fees, by day, coin and strategy, in riyals, dollars and other currencies.")],
    [CalendarDays, say("Your best and toughest days"), say("A P&L calendar that shows when you trade well and when you don't.")],
    [NotebookPen, say("A review ready for you"), say("Pick a week, a month or your own dates and read what went well and what to improve.")],
    [Bell, say("Alerts about you"), say("They are about your own habits, never about what to buy.")],
    [BookOpen, say("Built on research"), say("The habits come from published studies. The library has more than 1,300 works you can look up.")],
    [Languages, say("In your language"), say("Arabic, English, Turkish, Spanish, Chinese, Russian and Korean.")],
  ] as const;
  const trust = [
    [KeyRound, say("Connections are read-only. A key that can withdraw money is refused.")],
    [Users, say("Other users can't see your trades.")],
    [Trash2, say("Delete your account and all your data at any time.")],
    [ShieldCheck, say("No trading signals and no advice to buy or sell.")],
  ] as const;
  const faq = [
    [say("Will it tell me what to buy?"), say("No. TraderBoard looks only at trades you already made. It never gives signals or advice.")],
    [say("Is it only for crypto?"), say("No. It also reads MetaTrader 4 and 5 reports, and you can add any trade by hand.")],
    [say("How many trades do I need?"), say("You see your results from the first trade. Habits need more trades to be clear, and TraderBoard tells you when there aren't enough yet.")],
    [say("Do I have to connect my exchange?"), say("No. You can upload a file instead. If you do connect, use a read-only key. We never ask for your exchange password.")],
    [say("What does it cost?"), say("It's free during early access. After that, one plan with everything included costs 49 SAR a month.")],
  ];

  return (
    <div className="font-head min-h-screen bg-white text-brand">
      <div className="dark chess-bg bg-brand text-white [--sq:160px]">
        <header className={cn(wrap, "flex items-center justify-between gap-3 py-4")}>
          <Logo size={34} className="text-brand-cream" />
          <nav className="flex items-center gap-1 sm:gap-3">
            <LanguageMenu />
            <a href={`${base}/sign-in`} className={cn("inline-flex min-h-10 items-center whitespace-nowrap rounded-lg border border-white/30 px-4 text-sm font-semibold hover:bg-white/10 focus-visible:ring-white focus-visible:ring-offset-black", focus)}>{say("Sign in")}</a>
          </nav>
        </header>
        <section className={cn(wrap, "grid items-center gap-12 pb-16 pt-10 sm:pb-24 sm:pt-16 lg:grid-cols-[1.15fr_1fr]")}>
          <div className="space-y-6">
            <h1 className="text-4xl font-bold leading-[1.12] tracking-tight sm:text-6xl sm:leading-[1.08]">{say("Stop losing to your emotions")}</h1>
            <p className="max-w-xl text-lg leading-relaxed text-neutral-300">{say("TraderBoard reads the trades you already made, finds the habits that cost you money, and shows you how much.")}</p>
            <div className="flex flex-wrap gap-3">
              <Start onDark />
              <button type="button" onClick={enterExample} className={cn("inline-flex min-h-12 items-center justify-center rounded-xl border border-white/30 px-6 py-3 text-base font-semibold hover:bg-white/10 focus-visible:ring-white focus-visible:ring-offset-black", focus)}>{say("See an example account")}</button>
            </div>
            <p className="text-sm text-neutral-400">{say("Free during early access. No trading signals.")}</p>
          </div>
          <div className="flex justify-center lg:justify-end"><ExampleReport /></div>
        </section>
      </div>

      <main>
        <section className={cn(wrap, "pt-16 sm:pt-24")}>
          <Heading>{say("Review your trades like a chess player reviews a game")}</Heading>
          <p className="mt-5 max-w-2xl text-lg leading-relaxed text-neutral-600">{say("The market is your board, and every trade is a move. TraderBoard shows you which moves followed your plan, and which ones your emotions made.")}</p>
          <figure className="mt-10">
            <div className="grid items-center gap-10 rounded-2xl bg-brand p-6 text-white sm:p-10 lg:grid-cols-[1fr_1.1fr]">
              <ol className="divide-y divide-white/15">
                {moves.map(([mark, text, verdict]) => (
                  <li key={text} className="flex items-center gap-4 py-4">
                    <MoveMark mark={mark} />
                    <span className="min-w-0 flex-1 text-lg font-semibold leading-snug">{text}</span>
                    <span className="shrink-0 text-sm text-neutral-300">{verdict}</span>
                  </li>
                ))}
              </ol>
              <VolumeBoard />
            </div>
            <figcaption className="mt-3 text-sm text-neutral-600">{say("An example with invented numbers: sold × bought in each square. The outlined squares were the busiest.")}</figcaption>
          </figure>
          <div className="mt-10 grid gap-x-12 gap-y-8 md:grid-cols-2">
            {sides.map(([Icon, title, text]) => (
              <div key={title} className="flex gap-4">
                <Icon className="mt-1 h-7 w-7 shrink-0" aria-hidden />
                <div><h3 className="text-xl font-semibold">{title}</h3><p className="mt-2 leading-relaxed text-neutral-600">{text}</p></div>
              </div>
            ))}
          </div>
        </section>

        <section className={cn(wrap, "py-16 sm:py-24")}>
          <Heading>{say("Your trades already know the answers")}</Heading>
          <dl className="mt-10 grid gap-x-12 sm:grid-cols-2">
            {questions.map(([q, a]) => (
              <div key={q} className="border-t border-neutral-300 py-6">
                <dt className="text-xl font-semibold leading-snug">{q}</dt>
                <dd className="mt-2 leading-relaxed text-neutral-600">{a}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section id="how" className="scroll-mt-4 bg-[#F6F3EC] py-16 sm:py-24">
          <div className={wrap}>
            <Heading>{say("How it works")}</Heading>
            <ol className="mt-10 grid gap-6 md:grid-cols-3">
              {steps.map(([Icon, title, text], i) => (
                <li key={title} className="rounded-2xl bg-white p-6">
                  <div className="flex items-center justify-between"><Icon className="h-7 w-7" aria-hidden /><bdi className="text-3xl font-bold tabular-nums text-neutral-500">{i + 1}</bdi></div>
                  <h3 className="mt-5 text-lg font-semibold">{title}</h3>
                  <p className="mt-2 leading-relaxed text-neutral-600">{text}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section className={cn(wrap, "py-16 sm:py-24")}>
          <Heading>{say("What you get")}</Heading>
          <ul className="mt-10 grid gap-x-10 gap-y-9 sm:grid-cols-2 lg:grid-cols-3">
            {benefits.map(([Icon, title, text]) => (
              <li key={title} className="flex gap-4">
                <Icon className="mt-0.5 h-6 w-6 shrink-0" aria-hidden />
                <div><h3 className="font-semibold">{title}</h3><p className="mt-1 leading-relaxed text-neutral-600">{text}</p></div>
              </li>
            ))}
          </ul>
        </section>

        <section className="bg-brand py-16 text-white sm:py-24">
          <div className={cn(wrap, "grid gap-12 lg:grid-cols-2")}>
            <div>
              <Heading>{say("Your trades stay yours")}</Heading>
              <ul className="mt-8 space-y-5">
                {trust.map(([Icon, text]) => <li key={text} className="flex gap-3 leading-relaxed text-neutral-200"><Icon className="mt-0.5 h-5 w-5 shrink-0" aria-hidden />{text}</li>)}
              </ul>
            </div>
            <div className="self-start rounded-2xl bg-white p-6 text-brand sm:p-8">
              <h2 className="text-lg font-semibold">{say("One plan. Everything included.")}</h2>
              <p className="mt-4 flex flex-wrap items-baseline gap-x-2"><bdi dir="ltr" className="text-5xl font-bold tabular-nums">49</bdi><span className="text-neutral-600">{say("SAR a month")}</span></p>
              <p className="mt-4 flex gap-2 rounded-lg bg-[#F6F3EC] px-3 py-2.5 text-sm font-medium leading-relaxed"><Check className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />{say("Paid plans haven't started yet. Everything is free during early access.")}</p>
              <Start className="mt-6 w-full" />
              <p className="mt-4 text-xs leading-relaxed text-neutral-600">{say("The official news in TraderBoard, such as that of the European Central Bank, is also free on the sources' own websites.")}</p>
            </div>
          </div>
        </section>

        <section className={cn(wrap, "py-16 sm:py-24")}>
          <Heading>{say("Common questions")}</Heading>
          <div className="mt-8 max-w-3xl divide-y divide-neutral-300 border-y border-neutral-300">
            {faq.map(([q, a]) => (
              <details key={q} className="group">
                <summary className={cn("flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 py-4 text-lg font-semibold [&::-webkit-details-marker]:hidden focus-visible:ring-brand", focus)}>{q}<ChevronDown className="h-5 w-5 shrink-0 transition-transform group-open:rotate-180" aria-hidden /></summary>
                <p className="pb-5 leading-relaxed text-neutral-600">{a}</p>
              </details>
            ))}
          </div>
          <div className="mt-16 flex flex-wrap items-center justify-between gap-6 rounded-2xl bg-[#F6F3EC] p-6 sm:p-10">
            <p className="max-w-xl text-2xl font-bold leading-snug">{say("See what your trades say about you")}</p>
            <div className="flex flex-wrap gap-3">
              <Start />
              <button type="button" onClick={enterExample} className={cn("inline-flex min-h-12 items-center justify-center rounded-xl border border-brand/30 px-6 py-3 text-base font-semibold hover:bg-brand/5 focus-visible:ring-brand", focus)}>{say("See an example account")}</button>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-neutral-200">
        <div className={cn(wrap, "space-y-5 py-8 text-sm text-neutral-600")}>
          <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-4">
            <Logo size={26} className="text-brand" />
            <nav className="flex flex-wrap gap-x-5">
              {[["library", say("Research library")], ["about", say("About")], ["privacy", say("Privacy")], ["terms", say("Terms")]].map(([to, label]) => <a key={to} href={`${base}/${to}`} className="inline-flex min-h-10 items-center hover:text-brand hover:underline">{label}</a>)}
              {contactEmail && <a href={`mailto:${contactEmail}`} className="inline-flex min-h-10 items-center hover:text-brand hover:underline">{say("Contact us")}</a>}
            </nav>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-2 text-xs leading-relaxed">
            <p>{say("TraderBoard describes your past trades. It is for education only and is not financial advice.")}</p>
            <p>© {new Date().getFullYear()} {COMPANY}</p>
          </div>
        </div>
      </footer>
    </div>
  );
}
