import { useEffect, useId, useState, type ReactNode } from "react";
import { Bell, CalendarDays, CalendarRange, Check, Coins, LayoutDashboard, MousePointerClick, Palette, UserRound, type LucideIcon } from "lucide-react";
import { useLocationProperty } from "wouter/use-browser-location";
import { AccountSection } from "@/components/AccountSection";
import { ViewSwitch } from "@/components/layout/ViewSwitch";
import { AlertSettings } from "@/components/AlertSettings";
import { BoxPicker } from "@/components/BoxPicker";
import { GuideSetting } from "@/components/Guide";
import { LanguageButtons } from "@/components/Languages";
import { useNoteChange, useNotes, type NoteKind } from "@/components/layout/Bell";
import { codeOf, CurrencySign } from "@/components/layout/CurrencyPicker";
import { TextSize } from "@/components/layout/Look";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { CURRENCIES, currencyOf, GROUPS, isCash, type CurCode, type Currency } from "@/lib/currencies";
import { amountsHidden, currencyInfo, displayCurrency, setAmountsHidden, setDisplayCurrency } from "@/lib/currency";
import { NumberStyles } from "@/components/NumberStyles";
import type { Kind } from "@/lib/calendar-days";
import { leave, leftAt, type View as CalendarView } from "@/lib/calendar-place";
import { datesOf, localDay } from "@/lib/dates";
import { DENSITIES, setDensity, useDensity, type Density } from "@/lib/density";
import { DIM_TITLES } from "@/lib/dim-names";
import { DIMS, type Dim } from "@/lib/explore";
import { useI18n } from "@/lib/i18n";
import { setMainCurrency, useMainCurrencies } from "@/lib/main-currencies";
import { EXTRAS, keepStatement, lastStatement, useCalendarBox, useStatementOptions, type Statement } from "@/lib/results-options";
import { say } from "@/lib/say";
import { setShowScores, useShowScores } from "@/lib/score-pref";
import { openSource, PARTS, setSourcePref, useSourcePref, type Part, type SourcePref } from "@/lib/source-view";
import { STEPS, useSpan, type Step } from "@/lib/span";
import { useTheme, type Gains, type Theme, type ThemeChoice } from "@/lib/theme-context";
import { sameDates, setSameDates } from "@/lib/use-dates";
import { cn } from "@/lib/utils";

/** Settings: every choice in one place, saved the moment it is made. What each one does is in the lib file it calls. */
const SECTIONS: { id: string; title: string; icon: LucideIcon }[] = [
  { id: "look", title: "Look", icon: Palette }, { id: "money", title: "Money", icon: Coins }, { id: "numbers", title: "Numbers and their sources", icon: MousePointerClick },
  { id: "dates", title: "Dates", icon: CalendarRange }, { id: "results", title: "Calendar and statements", icon: CalendarDays }, { id: "dashboard", title: "Dashboard", icon: LayoutDashboard }, { id: "notifications", title: "Notifications", icon: Bell },
  { id: "account", title: "Account and data", icon: UserRound },
];

export default function Settings() {
  const hash = useLocationProperty(() => window.location.hash.slice(1));
  const [at, setAt] = useState(hash || SECTIONS[0].id);
  useEffect(() => { if (hash) { document.getElementById(hash)?.scrollIntoView(); setAt(hash); } }, [hash]);
  // The list on the side follows the page.
  useEffect(() => {
    const seen = new IntersectionObserver(list => { const top = list.filter(e => e.isIntersecting)[0]; if (top) setAt(top.target.id); }, { rootMargin: "-15% 0px -75% 0px" });
    SECTIONS.forEach(s => { const el = document.getElementById(s.id); if (el) seen.observe(el); });
    return () => seen.disconnect();
  }, []);
  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-3xl font-bold tracking-tight">{say("Settings")}</h1>
        <p className="mt-1 text-muted-foreground">{say("How TraderBoard looks, what its numbers show and what it tells you. Every choice is saved at once.")}</p>
      </header>
      <div className="grid items-start gap-6 lg:grid-cols-[13rem_minmax(0,1fr)]">
        <nav aria-label={say("Settings")} className="hidden lg:sticky lg:top-16 lg:block">
          <ul className="space-y-1">
            {SECTIONS.map(({ id, title, icon: Icon }) => (
              <li key={id}>
                <a href={`#${id}`} aria-current={at === id ? "true" : undefined}
                  className={cn("flex items-center gap-2.5 rounded-full px-3.5 py-2 text-sm transition-colors", at === id ? "bg-primary/12 font-semibold text-primary" : "text-muted-foreground hover:bg-primary/8 hover:text-foreground")}>
                  <Icon aria-hidden className="h-4 w-4 shrink-0" />{say(title)}
                </a>
              </li>
            ))}
          </ul>
        </nav>
        <div className="min-w-0 space-y-5">
          <LookSettings />
          <MoneySettings />
          <NumberSettings />
          <DateSettings />
          <ResultSettings />
          <DashboardSettings />
          <div id="notifications" className="scroll-mt-16 space-y-5"><NoteSettings /><AlertSettings /></div>
          <div id="account" className="scroll-mt-16"><AccountSection /></div>
        </div>
      </div>
    </div>
  );
}

// ── The parts a section is made of ───────────────────────────────────────────

function Section({ id, about, children }: { id: string; about?: string; children: ReactNode }) {
  const s = SECTIONS.find(x => x.id === id)!;
  return (
    <section id={id === "notifications" ? undefined : id} aria-labelledby={`${id}-title`} className="scroll-mt-16 rounded-2xl border border-border bg-card p-6">
      <h2 id={`${id}-title`} className="flex items-center gap-2 text-lg font-semibold"><s.icon aria-hidden className="h-5 w-5 text-primary" />{say(s.title)}</h2>
      {about && <p className="mt-1 text-sm text-muted-foreground">{about}</p>}
      <div className="mt-2 divide-y divide-border">{children}</div>
    </section>
  );
}
const Row = ({ title, about, children, off, stacked }: { title: string; about?: string; children: ReactNode; off?: boolean; stacked?: boolean }) => (
  <div className={cn("py-4 last:pb-0", stacked ? "space-y-3" : "flex items-center justify-between gap-x-6 max-md:flex-wrap max-md:gap-y-3", off && "pointer-events-none opacity-45")} aria-disabled={off || undefined}>
    <div className={cn("min-w-0 max-w-2xl space-y-0.5", !stacked && "max-md:flex-[1_1_60%]")}>
      <p className="font-medium">{title}</p>
      {about && <p className="text-sm text-muted-foreground">{about}</p>}
    </div>
    {children}
  </div>
);
const Toggle = ({ on, set, title, about, off }: { on: boolean; set: (on: boolean) => void; title: string; about?: string; off?: boolean }) => (
  <Row title={title} about={about} off={off}><Switch checked={on} onCheckedChange={set} disabled={off} aria-label={title} /></Row>
);
function Choice<T extends string>({ value, set, options, label }: { value: T; set: (v: T) => void; options: [T, string][]; label: string }) {
  return (
    <div className="seg shrink-0 text-sm" role="group" aria-label={label}>
      {options.map(([k, name]) => <button key={k} type="button" aria-pressed={value === k} onClick={() => set(k)} className="px-3.5 py-1 font-medium text-muted-foreground">{name}</button>)}
    </div>
  );
}

// ── Look ─────────────────────────────────────────────────────────────────────

/** A choice that shows itself: a small drawing, its name, and a mark on the one that is on. */
function PictureCard({ on, pick, name, about, children }: { on: boolean; pick: () => void; name: string; about: string; children: ReactNode }) {
  return (
    <button type="button" aria-pressed={on} onClick={pick}
      className={cn("flex flex-col overflow-hidden rounded-xl border-2 text-start transition-all hover:-translate-y-0.5 hover:shadow-lg", on ? "border-primary shadow-md" : "border-border")}>
      {children}
      <span className="flex w-full flex-1 items-center justify-between gap-2 bg-card px-3 py-2.5">
        <span><span className="block text-sm font-semibold">{say(name)}</span><span className="block text-xs text-muted-foreground">{say(about)}</span></span>
        <span className={cn("grid h-5 w-5 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground", !on && "invisible")}><Check aria-hidden className="h-3 w-3" /></span>
      </span>
    </button>
  );
}

/** The site in small, in the real colours of one theme (index.css), whichever one is on. */
const ink = (name: string) => `hsl(var(--${name}))`;
const SmallSite = ({ look, cut }: { look: Theme; cut?: string }) => (
  <g className={look} clipPath={cut}>
    <rect width="224" height="112" fill={ink("background")} /><rect width="46" height="112" fill={ink("sidebar")} />
    <rect x="9" y="10" width="28" height="6" rx="3" fill={ink("sidebar-foreground")} />
    {[0, 1, 2, 3].map(i => <rect key={i} x="9" y={28 + i * 13} width={i === 1 ? 28 : 22} height="5" rx="2.5" fill={ink(i === 1 ? "sidebar-primary" : "sidebar-foreground")} opacity={i === 1 ? 1 : 0.3} />)}
    <rect x="58" y="12" width="48" height="8" rx="4" fill={ink("foreground")} />
    <rect x="170" y="10" width="42" height="13" rx="6.5" fill={ink("primary")} />
    {[0, 1, 2].map(i => <g key={i}><rect x={58 + i * 53} y="32" width="47" height="27" rx="5" fill={ink("card")} stroke={ink("border")} /><rect x={65 + i * 53} y="43" width="24" height="6" rx="3" fill={i === 1 ? "var(--down-500)" : "var(--up-500)"} /></g>)}
    <rect x="58" y="67" width="153" height="36" rx="5" fill={ink("card")} stroke={ink("border")} />
    <path d="M66 94 88 87 108 91 130 79 152 84 176 74 203 77" fill="none" stroke={ink("primary")} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
  </g>
);
const THEMES: { id: ThemeChoice; name: string; about: string }[] = [
  { id: "light", name: "Light", about: "Ivory page, deep navy" }, { id: "dark", name: "Dark", about: "Midnight navy, champagne gold" }, { id: "auto", name: "Automatic", about: "Light or dark, like your device" },
];

/** The same small week in each pair of colours, so people choose with their own eyes. */
const SmallWeek = ({ pair }: { pair: Gains }) => (
  <svg viewBox="0 0 224 74" aria-hidden data-gains={pair} className="block w-full border-b border-border bg-card">
    <path d="M12 41H126" stroke={ink("border")} strokeWidth="1.5" />
    {[20, -12, 27, -19, 9, -7, 24].map((v, i) => <rect key={i} x={15 + i * 16} y={v > 0 ? 41 - v : 41} width="11" height={Math.abs(v)} rx="2" fill={v > 0 ? "var(--up-500)" : "var(--down-500)"} />)}
    {[0.9, -0.5, 0.35, 0.7, -0.9, 0.5, -0.35, 0.6, 0.3, -0.7, 0.45, 0.8].map((v, i) => <rect key={i} x={142 + (i % 4) * 18} y={13 + Math.floor(i / 4) * 17} width="15" height="14" rx="3" fill={v > 0 ? "var(--up-500)" : "var(--down-500)"} opacity={Math.abs(v)} />)}
  </svg>
);
const PAIRS: { id: Gains; name: string; about: string }[] = [{ id: "green", name: "Green and red", about: "The usual colors" }, { id: "blue", name: "Blue and orange", about: "Easier to tell apart if you are color-blind" }];

function LookSettings() {
  const { t } = useI18n(), { choice, setChoice, gains, setGains } = useTheme(), half = useId();
  return (
    <Section id="look">
      <Row title={say("Colors")} stacked>
        <div className="grid max-w-2xl grid-cols-2 gap-4 max-md:gap-3 sm:grid-cols-3">
          {THEMES.map(({ id, name, about }) => (
            <PictureCard key={id} on={choice === id} pick={() => setChoice(id)} name={name} about={about}>
              <svg viewBox="0 0 224 112" aria-hidden className="block w-full">
                {id === "auto" ? <><clipPath id={half}><path d="M138 0H224V112H86z" /></clipPath><SmallSite look="light" /><SmallSite look="dark" cut={`url(#${half})`} /></> : <SmallSite look={id} />}
              </svg>
            </PictureCard>
          ))}
        </div>
      </Row>
      <Row title={say("Gains and losses")} about={say("Losses also carry a minus, so color is never the only sign.")} stacked>
        <div className="grid max-w-lg grid-cols-2 gap-4 max-md:gap-3">
          {PAIRS.map(({ id, name, about }) => <PictureCard key={id} on={gains === id} pick={() => setGains(id)} name={name} about={about}><SmallWeek pair={id} /></PictureCard>)}
        </div>
      </Row>
      <Row title={say("How much to show")} about={say("Lite shows the main things in plain words. Advanced shows every page, number and filter. Both use the same numbers.")}><ViewSwitch /></Row>
      <Row title={say("Text size")} about={say("For the whole site.")}><TextSize /></Row>
      <Row title={t("settings.language")} stacked><LanguageButtons label={t("settings.language")} /></Row>
    </Section>
  );
}

// ── Money ────────────────────────────────────────────────────────────────────

/** One currency to click: the whole site then shows money in it. */
function CurrencyCard({ c, className }: { c: Currency; className?: string }) {
  const on = c.code === displayCurrency();
  return (
    <button type="button" aria-pressed={on} onClick={() => setDisplayCurrency(c.code as CurCode)}
      className={cn("flex w-full items-center gap-2.5 rounded-xl border px-3 py-2.5 text-start transition-colors", on ? "border-primary bg-primary/12" : "border-border hover:border-primary/50 hover:bg-primary/8", className)}>
      <CurrencySign c={c} on={on} big />
      <span className="min-w-0 flex-1"><span className="block text-sm font-medium leading-tight">{say(c.name)}</span><span className="block text-[11px] text-muted-foreground">{codeOf(c)}</span></span>
      {on && <Check aria-hidden className="h-4 w-4 shrink-0 text-primary" />}
    </button>
  );
}
function MoneySettings() {
  const main = useMainCurrencies();
  const [group, setGroup] = useState<Currency["group"]>(currencyInfo().group);
  return (
    <Section id="money" about={say("Click a currency to see the whole site in it. Finished trades use the rate of the day they closed.")}>
      <Row title={say("Your three main currencies")} about={say("They are always in the menu at the top of the page. Any currency can take one of the places.")} stacked>
        <div className="grid gap-3 sm:grid-cols-3">
          {main.map((code, i) => (
            <div key={i} className="space-y-1.5">
              <CurrencyCard c={currencyOf(code)!} />
              <select value={code} onChange={e => setMainCurrency(i, e.target.value as CurCode)} aria-label={say("Main currency {n}", { n: i + 1 })} className="h-8 w-full border text-xs">
                {GROUPS.map(([g, name]) => <optgroup key={g} label={say(name)}>{CURRENCIES.filter(c => c.group === g).map(c => <option key={c.code} value={c.code}>{say(c.name)}</option>)}</optgroup>)}
              </select>
            </div>
          ))}
        </div>
      </Row>
      <Row title={say("All currencies")} stacked>
        <Choice<Currency["group"]> label={say("All currencies")} value={group} set={setGroup} options={GROUPS.map(([g, name]) => [g, say(name)])} />
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-4">{CURRENCIES.filter(c => c.group === group).map(c => <CurrencyCard key={c.code} c={c} />)}</div>
      </Row>
      <Row title={say("How amounts are written")} about={say("K stands for thousands and M for millions; rest the mouse on one to see the full amount. The scale beside a chart stays short. Coins and gold keep their own decimals.")} off={!isCash(currencyInfo())} stacked><NumberStyles className="max-w-lg" /></Row>
      <Toggle on={amountsHidden()} set={setAmountsHidden} title={say("Hide amounts")} about={say("Every amount of money is shown as dots, so you can open the site with others around. Percentages and counts stay.")} />
    </Section>
  );
}

// ── Numbers and their sources ────────────────────────────────────────────────

const PART_NAMES: Record<Part, [string, string]> = {
  how: ["How it is calculated", "The calculation, step by step."], made: ["What it is made of", "Bars to click, by day, coin, habit and more."],
  from: ["Where the trades came from", "Which exchange, which dates, and what is missing."], trades: ["The trades behind it", "The biggest or the newest, each a click away."],
};
function NumberSettings() {
  const p = useSourcePref();
  const splits: ["auto" | Dim, string][] = [["auto", say("What says most")], ...DIMS.filter(d => d !== "time").map((d): [Dim, string] => [d, say(DIM_TITLES[d])])];
  const tryIt = () => { const { from, to } = datesOf("last90"); openSource({ name: say("Net P&L"), measure: "net", from, to }); };
  return (
    <Section id="numbers" about={say("Click a number or a bar anywhere on the site to see where it comes from.")}>
      <Row title={say("Click numbers to see their source")}>
        <div className="flex items-center gap-4">
          {p.on && <Button size="sm" variant="outline" onClick={tryIt}>{say("Try it")}</Button>}
          <Switch checked={p.on} onCheckedChange={on => setSourcePref({ on })} aria-label={say("Click numbers to see their source")} />
        </div>
      </Row>
      <Row off={!p.on} title={say("Mark the numbers you can click")} about={say("With a dotted line under them.")}>
        <Choice<SourcePref["marks"]> label={say("Mark the numbers you can click")} value={p.marks} set={marks => setSourcePref({ marks })} options={[["hover", say("Under the mouse")], ["always", say("Always")]]} />
      </Row>
      <Row off={!p.on} title={say("What opens beside the page")} stacked>
        <div className="grid gap-2 sm:grid-cols-2">
          {PARTS.map(k => (
            <label key={k} className={cn("flex cursor-pointer items-start justify-between gap-3 rounded-xl border p-3 transition-colors", p.parts[k] ? "border-primary/40 bg-primary/8" : "border-border hover:bg-primary/8")}>
              <span><span className="block text-sm font-medium">{say(PART_NAMES[k][0])}</span><span className="block text-xs text-muted-foreground">{say(PART_NAMES[k][1])}</span></span>
              <Switch checked={p.parts[k]} disabled={!p.on} onCheckedChange={on => setSourcePref({ parts: { ...p.parts, [k]: on } })} aria-label={say(PART_NAMES[k][0])} />
            </label>
          ))}
        </div>
      </Row>
      <Row off={!p.on || !p.parts.made} title={say("Split a number first by")} about={say("You can change it in the panel any time.")}>
        <select value={p.by} onChange={e => setSourcePref({ by: e.target.value as SourcePref["by"] })} aria-label={say("Split a number first by")} className="h-9 border text-sm">
          {splits.map(([k, name]) => <option key={k} value={k}>{name}</option>)}
        </select>
      </Row>
    </Section>
  );
}

// ── Dates and dashboard ──────────────────────────────────────────────────────

function DateSettings() {
  const [same, setSame] = useState(sameDates);
  return (
    <Section id="dates">
      <Toggle on={same} set={on => { setSameDates(on); setSame(on); }} title={say("Same dates on every page")} about={say("The dates you choose on one page stay when you open another. Turn this off to let each page keep its own.")} />
    </Section>
  );
}
const COLUMNS: Record<Step, string> = { week: "Weeks", month: "Months", quarter: "Quarters", year: "Years" };
function ResultSettings() {
  const { t } = useI18n(), [box, setBox] = useCalendarBox(), options = useStatementOptions(), { span, setStep } = useSpan("pnl"), today = localDay();
  const [place, setPlace] = useState<CalendarView>(() => leftAt(today)?.view ?? "year"), [first, setFirst] = useState(lastStatement);
  const names: Record<Kind, string> = { pnl: t("nav.pnl"), cash: t("nav.cashFlow") };
  return (
    <Section id="results" about={say("The same choices are on the pages themselves. Whatever you change there is kept here too.")}>
      <Row title={say("The calendar opens on")}>
        <Choice<CalendarView> label={say("The calendar opens on")} value={place} set={v => { setPlace(v); leave({ view: v, y: Number(today.slice(0, 4)), m: Number(today.slice(5, 7)) - 1 }, today); }} options={[["month", say("Month")], ["year", say("Year")], ["years", say("All years")]]} />
      </Row>
      <Row title={say("Show in each box of the calendar")}><BoxPicker value={box} onChange={setBox} /></Row>
      <Row title={say("Statements open on")}><Choice<Statement> label={say("Statements open on")} value={first} set={s => { setFirst(s); keepStatement(s); }} options={[["/income", names.pnl], ["/cash-flow", names.cash]]} /></Row>
      <Row title={say("Columns of the statements")}><Choice<Step> label={say("Columns of the statements")} value={span.by} set={setStep} options={STEPS.map(s => [s, say(COLUMNS[s])])} /></Row>
      {EXTRAS.map(e => <Toggle key={e.key} on={options.on(e.key)} set={on => options.set(e.key, on)} title={say(e.name)} about={say(e.about)} />)}
    </Section>
  );
}
const VIEWS: Record<Density, string> = { compact: "Compact", standard: "Standard", comfortable: "Comfortable" };
function DashboardSettings() {
  const view = useDensity(), scores = useShowScores();
  return (
    <Section id="dashboard">
      <Row stacked title={say("Overview")} about={say("Compact: periods beside their trades. Standard: five cards. Comfortable: one period at a time, larger.")}>
        <Choice<Density> label={say("Overview")} value={view} set={setDensity} options={DENSITIES.map(d => [d, say(VIEWS[d])])} />
      </Row>
      <Toggle on={scores} set={setShowScores} title={say("Discipline and Risk scores")} about={say("Show both scores on each Dashboard card and above its trades.")} />
      <GuideSetting />
    </Section>
  );
}

// ── Notifications ────────────────────────────────────────────────────────────

const KIND_NAMES: Record<NoteKind, [string, string]> = {
  connection: ["A connection has stopped", "New trades from an exchange are not arriving."], gaps: ["What your data covers", "What an exchange could not give us, so you know what the numbers cover."],
  plan: ["Trades past your plan", "When a trade goes past a rule you set on My Strategy."], long_open: ["Open longer than your winners", "A trade still open after most of your winning ones had closed."], liquidation: ["Liquidations", "A trade that was liquidated in the last two weeks."],
  new_trades: ["New trades arrived", "How many were added, and from where."], review: ["Your week or month is ready to review", "On the day after it ends."],
  reply: ["We answered your message", "Replies to what you send on the Feedback page."], import: ["Time to update your trades", "Once a week, only if you add files yourself."],
};
function NoteSettings() {
  const { data } = useNotes(), change = useNoteChange();
  return (
    <Section id="notifications" about={say("What the bell at the top of the page tells you about.")}>
      {data?.kinds.map(k => (
        <Toggle key={k} title={say(KIND_NAMES[k][0])} about={say(KIND_NAMES[k][1])} on={!data.off.includes(k)}
          set={on => change.mutate({ off: on ? data.off.filter(x => x !== k) : [...data.off, k] })} />
      ))}
    </Section>
  );
}
