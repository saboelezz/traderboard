import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ArrowUpRight } from "lucide-react";
import { Link, useLocation, useParams } from "wouter";
import { Amount } from "@/components/Amount";
import { Money as Worth, useBalance, useNow } from "@/components/Balance";
import { CoinLogo, coinOf } from "@/components/CoinLogo";
import DateChooser from "@/components/DateChooser";
import { Fees } from "@/components/FeeParts";
import { Fill } from "@/components/Fill";
import { hover } from "@/components/FollowTip";
import { useEarly } from "@/components/HabitCheck";
import { Columns, Panel, PickBar, colourOf, heldMs, tickText, worth } from "@/components/Interactive";
import { CoinNow } from "@/components/MarketBits";
import { Ltr, pct } from "@/components/MoneyBoard";
import { Liquidated } from "@/components/MoneyMoves";
import { Figure, Switch } from "@/components/Panel";
import { AmountSide, SortButton, TradeSub, ariaSort, useSort } from "@/components/SortHead";
import { SourceScope, Sourced } from "@/components/Sourced";
import { Inside, SumsTip, TradeTip, VersusTip, sumRows, type Versus } from "@/components/Tips";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { startOf, slots } from "@/lib/chart-build";
import { slotName, tick } from "@/lib/chart-names";
import { ENOUGH, anyHabit, habitLines, placeOf, whatWorks, type HabitLine, type Side } from "@/lib/coin-view";
import { coinPage, coinTrades } from "@/lib/coins";
import { amountsHidden } from "@/lib/currency";
import { datesOf, localDay, type DateRange } from "@/lib/dates";
import { useDimNames } from "@/lib/dim-names";
import { naturalStep, pick, sums, sumsBy, type Dim, type Picks, type Sums } from "@/lib/explore";
import { say, spanText, when } from "@/lib/say";
import { sorted, type SortValue } from "@/lib/sort";
import { matches, namedHabit, type SourceTrade } from "@/lib/source";
import { useDates } from "@/lib/use-dates";
import { useHistory } from "@/lib/use-history";
import { oneOf, useKept } from "@/lib/use-kept";
import { useTrades } from "@/lib/use-trades";
import { adds } from "@/lib/adds";
import { cards, isPhone } from "@/lib/cards";
import { cn } from "@/lib/utils";

/**
 * One coin: what it gave, in a sentence; the result over time; the habits on it beside those on the other coins; its trades.
 * Opened by a coin's name anywhere on the site, not from the menu. Everything is worked out here (lib/coin-view.ts) from
 * the same list of trades the other pages use, so its numbers are theirs. Spot and futures of a coin count together.
 */
interface View { picks: Picks }
const START: View = { picks: {} };
const list = (x: unknown) => x === undefined || (Array.isArray(x) && x.every(k => typeof k === "string"));
const read = (x: unknown): View | null => { const p = (x as View | null)?.picks; return p && typeof p === "object" && list(p.time) && list(p.habit) ? { picks: { time: p.time, habit: p.habit } } : null; };
const SORTS = ["at", "amount", "held", "habit", "fees", "net"] as const;
type SortBy = (typeof SORTS)[number];
const FIRST = 15;

/** Another coin is another page: what was clicked on the last one stays there. */
export default function CoinPage() {
  const { coin: asked = "" } = useParams<{ coin: string }>();
  let coin = asked;
  try { coin = decodeURIComponent(asked); } catch { /* already plain */ }
  coin = coin.toUpperCase();
  return <OneCoin key={coin} coin={coin} />;
}

function OneCoin({ coin }: { coin: string }) {
  const [, go] = useLocation(), names = useDimNames(), early = useEarly();
  const [range, setRange] = useDates();
  const { view, change, undo, canUndo } = useHistory<View>(`tb_coin_${coin}`, START, read);
  const [way, setWay] = useKept<"each" | "sum">("tb_coin_chart", "each", oneOf(["each", "sum"] as const));
  const [sort, setSort] = useSort<SortBy>("tb_sort_coin_trades", SORTS, { key: "at", down: true });
  const [more, setMore] = useState(() => (isPhone() ? 10 : FIRST));
  const { trades: loaded, from: asked, isError, refetch } = useTrades(range.from, range.to);

  /** The dates stand in the address too, so coming back from a trade finds them. */
  const choose = (r: DateRange) => { setRange(r); go(coinPage(coin, r.from, r.to), { replace: true }); };
  const dates = `${range.from}:${range.to}`, before = useRef(dates);
  useEffect(() => { if (before.current !== dates) { before.current = dates; change(v => ({ picks: { ...v.picks, time: undefined } })); } }, [dates, change]);

  const mine = useMemo(() => (loaded ?? []).filter(t => t.coin === coin) as SourceTrade[], [loaded, coin]);
  const others = useMemo(() => (loaded ?? []).filter(t => t.coin !== coin) as SourceTrade[], [loaded, coin]);
  const coins = useMemo(() => [...sumsBy(loaded ?? [], t => t.coin)].sort((a, b) => b[1].trades - a[1].trades || a[0].localeCompare(b[0])).map(([c]) => c), [loaded]);
  const first = useMemo(() => mine.reduce((a, t) => (t.day < a ? t.day : a), range.to), [mine, range.to]);
  const from = range.preset !== "custom" && first > asked ? first : asked, to = range.to, step = naturalStep(from, to);
  const ps = useMemo(() => slots(from, to, step), [from, to, step]);

  const picks = useMemo<Picks>(() => { const time = view.picks.time?.filter(k => ps.some(p => p.key === k)); return { time: time?.length ? time : undefined, habit: view.picks.habit?.length ? view.picks.habit : undefined }; }, [view.picks, ps]);
  const inTime = useMemo(() => (t: SourceTrade) => !picks.time || picks.time.includes(startOf(step, t.day)), [picks.time, step]);
  const inHabit = useMemo(() => (t: SourceTrade) => !picks.habit || picks.habit.some(h => t.habits?.includes(h)), [picks.habit]);
  const chosen = useMemo(() => mine.filter(t => inTime(t) && inHabit(t)), [mine, inTime, inHabit]);
  const seen = useMemo(() => mine.filter(inHabit), [mine, inHabit]), by = useMemo(() => sumsBy(seen, t => startOf(step, t.day)), [seen, step]);
  /** The result of every period up to and with this one. */
  const sofar = useMemo(() => { let sum = 0; return new Map(ps.map(p => [p.key, (sum += by.get(p.key)?.net ?? 0)])); }, [ps, by]);
  const listed = useMemo(() => {
    const of: Record<SortBy, (t: SourceTrade) => SortValue> = { at: t => Date.parse(t.at), amount: worth, held: t => (t.closedAt ? heldMs(t) : null), habit: t => { const h = namedHabit(t); return h && names("habit", h); }, fees: t => t.fees, net: t => t.net };
    return sorted<SourceTrade>(chosen, of[sort.key], sort.down);
  }, [chosen, sort]); // eslint-disable-line react-hooks/exhaustive-deps
  const pickTime = useCallback((keys: string[], add: boolean) => change(v => ({ picks: pick(v.picks, "time", keys, add) })), [change]);

  const choices = coins.includes(coin) ? coins : [coin, ...coins];
  const header = (
    <div className="flex flex-wrap items-start justify-between gap-4">
      <div>
        <h1 className="flex items-center gap-2.5 text-2xl font-bold tracking-tight"><CoinLogo symbol={coin} size={32} /><bdi dir="ltr">{coin}</bdi></h1>
        <p className="mt-1 max-w-3xl text-sm text-muted-foreground">{say("How this coin went for you, and how you trade it.")}</p>
      </div>
      <div className="flex flex-wrap items-center gap-2 max-md:w-full">
        {choices.length > 1 && (
          <select value={coin} onChange={e => go(coinPage(e.target.value, range.from, range.to))} aria-label={say("Go to another coin")} title={say("Go to another coin")} className="h-9 rounded-lg border border-border bg-card px-2 text-sm font-medium">
            {choices.map(c => <option key={c} value={c}>{c}</option>)}
          </select>
        )}
        <DateChooser value={range} onChange={choose} />
      </div>
    </div>
  );
  if (isError) return <div className="space-y-4">{header}<div className="space-y-3 rounded-xl border border-border p-6 text-sm"><p>{say("Your trades could not be loaded.")}</p><Button size="sm" variant="outline" onClick={() => void refetch()}>{say("Try again")}</Button></div></div>;
  if (!loaded) return <div className="space-y-4">{header}<Skeleton className="h-20 rounded-xl" /><Skeleton className="h-64 rounded-xl" /><Skeleton className="h-64 rounded-xl" /></div>;

  const s = sums(mine), few = mine.length < ENOUGH, nameOf = (d: Dim, k: string) => { if (d !== "time") return names(d, k); const p = ps.find(x => x.key === k); return p ? slotName(step, p) : k; };
  const clear = (d: Dim) => () => change(v => ({ picks: { ...v.picks, [d]: undefined } }));
  const click = (d: Dim, k: string, add: boolean) => change(v => ({ picks: pick(v.picks, d, [k], add) }));
  // The Trades page finds a coin by how its pairs begin, so "S" would bring SOL too: then there is no link.
  const sameThere = !others.some(t => matches(t, { q: coin }));

  if (!mine.length) {
    return (
      <div className="space-y-4">
        {header}
        <div className="grid gap-2 sm:max-w-xs"><Own coin={coin} /></div>
        <CoinNow symbol={coin} />
        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-border bg-card p-4 text-sm">
          <p className="min-w-0 flex-1 basis-56">{say("No finished trades on {coin} in these dates.", { coin })}</p>
          {range.preset !== "all" && <Button size="sm" onClick={() => choose(datesOf("all"))}>{say("Show all my dates")}</Button>}
        </div>
      </div>
    );
  }

  const time = (p: (typeof ps)[number]) => (
    <SumsTip name={slotName(step, p)} s={by.get(p.key)} all={seen.length} hint={say("Click to filter, or drag across several.")}>
      <p className="flex justify-between gap-4 border-t border-border pt-1.5"><span className="text-muted-foreground">{say("Running total")}</span><Amount v={sofar.get(p.key)!} className="font-medium" /></p>
      <Inside trades={seen.filter(t => startOf(step, t.day) === p.key)} skip={["coin"]} />
    </SumsTip>
  );

  return (
    <SourceScope from={asked} to={to} where={{ coin }}>
      <div className="space-y-4">
        {header}
        <Answer coin={coin} mine={mine} all={loaded as SourceTrade[]} />

        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-5">
          <Figure label={say("Net P&L")} term="netPnl" value={<Sourced m="net" name={say("Net P&L")}><Amount v={s.net} /></Sourced>} sub={say("After fees")} />
          <Figure label={say("Average trade")} term="expectancy" value={<Sourced m="avg" name={say("Average trade")}><Amount v={s.avg!} /></Sourced>} sub={say("Trades: {n}", { n: s.trades })} />
          <Figure label={say("Win rate")} term="winRate" value={<Sourced m="winRate" name={say("Win rate")}><Ltr>{pct(s.winRate)}</Ltr></Sourced>} sub={say("{a} of {b}", { a: s.wins, b: s.trades })} />
          <Figure label={say("Total fees")} term="fees" value={<Sourced m="fees" name={say("Total fees")}><Amount v={-s.fees} /></Sourced>} sub={say("Already inside the net P&L")} />
          <Own coin={coin} />
        </div>
        <CoinNow symbol={coin} />

        <PickBar hint={say("Click any bar or habit and the rest follows. Hold Ctrl to choose several.")} picks={picks} nameOf={nameOf} onRemove={(d, k) => (k == null ? clear(d)() : click(d, k, true))} undo={undo} canUndo={canUndo} reset={() => change(() => ({ picks: {} }))} canReset={!!(picks.time || picks.habit)} />

        <div className="grid gap-3 lg:grid-cols-2">
          <Panel title={say("Your result over time")} active={!!picks.time} onClear={clear("time")} right={<Switch<"each" | "sum"> value={way} onChange={k => setWay(k)} label={say("Your result over time")} options={[["each", say("Each period")], ["sum", say("Running total")]]} />}>
            <Columns ps={ps} value={k => (way === "sum" ? sofar.get(k)! : by.get(k)?.net ?? null)} colour={v => colourOf("net", v)} text={v => tickText("net", v)} name={p => slotName(step, p)} short={p => tick(step, p.key)} picked={picks.time} onPick={pickTime} body={time} height={few ? "h-56" : "h-56 lg:h-[23rem]"} />
          </Panel>
          <Panel folds title={say("Your habits on this coin")} active={!!picks.habit} onClear={clear("habit")}>
            {few ? <p className="text-sm text-muted-foreground">{say("With {n} or more finished trades, this shows how you trade this coin beside your other coins.", { n: ENOUGH })}</p>
              : <Habits coin={coin} mine={mine.filter(inTime)} others={others.filter(inTime)} picked={picks.habit} onPick={(k, add) => click("habit", k, add)} early={!!early} />}
          </Panel>
        </div>

        <section className="rounded-xl border border-border bg-card p-3" aria-label={say("Your trades")}>
          <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold">{say("Your trades")} <span className="font-normal text-muted-foreground"><Ltr>{chosen.length === mine.length ? mine.length : `${chosen.length} / ${mine.length}`}</Ltr></span></h2>
            {sameThere && <Link href={coinTrades(coin, asked, to)} className="inline-flex items-center gap-0.5 text-xs text-primary hover:underline">{say("Open in Trades")}<ArrowUpRight className="h-3 w-3 rtl:-scale-x-100" /></Link>}
          </div>
          <Trades list={listed.slice(0, more)} sort={sort} onSort={setSort} names={names} />
          {listed.length > more && <button type="button" onClick={() => setMore(more + 50)} className="mt-2 text-sm font-medium text-primary hover:underline">{say("Show more")}</button>}
          {!listed.length && <p className="py-3 text-sm text-muted-foreground">{say("No trades match all of these choices.")}</p>}
        </section>
        <p className="text-xs text-muted-foreground">{say("Spot and futures of this coin count together. All of this describes your own past trades; it does not say what comes next.")}</p>
      </div>
    </SourceScope>
  );
}

// ── the answer, in a sentence or two ────────────────────────────────────────
const SIDES: Record<Side, () => string> = {
  short_held: () => say("trades held up to a day"), long_held: () => say("trades held longer than a day"), long: () => say("long trades"), short: () => say("short trades"),
};
/** Two groups of trades side by side. Their totals differ with their size, so only the rate and the average are compared. */
const compared = (a: Sums, b: Sums) => sumRows(a, b).map(([name, u, x, y], i): Versus => [name, u, x, y, ![2, 3].includes(i)]);
const capital = (text: string) => text.replace(/^./, c => c.toUpperCase());
function Answer({ coin, mine, all }: { coin: string; mine: SourceTrade[]; all: SourceTrade[] }) {
  const s = sums(mine), place = placeOf(all, coin), works = whatWorks(mine), n = mine.length, name = <bdi dir="ltr" className="font-semibold">{coin}</bdi>;
  const parts = { coin: name, v: <Amount v={s.net} said className="font-semibold" />, n: <Ltr>{n}</Ltr> };
  const strong = (x: ReactNode) => <span className="font-semibold">{x}</span>;
  return (
    <div className="space-y-1 rounded-xl bg-muted px-4 py-3 leading-relaxed">
      <p className="text-base">
        {place && <span {...hover(() => <PlaceTip all={all} coin={coin} />)}>
          <Fill parts={{ coin: name, r: <Ltr>{place.rank}</Ltr>, of: <Ltr>{place.of}</Ltr> }} text={place.rank === 1 && s.net > 0 ? say("{coin} is your best coin in these dates.") : place.rank === place.of && s.net < 0 ? say("Of your {of} main coins, {coin} has the most room to improve.") : say("{coin} is number {r} of your {of} main coins by result.")} />
        </span>}{place && " "}
        <Fill parts={parts} text={s.net >= 0 ? say("You made {v} on it in [n|# trade|# trades].") : say("It cost you {v} in [n|# trade|# trades].")} />
      </p>
      <p className="text-sm">
        {n < ENOUGH ? <span className="text-muted-foreground">{say("With {n} or more finished trades, this also tells what works for you here.", { n: ENOUGH })}</span>
          : !works ? <span className="text-muted-foreground">{say("No side or holding time clearly works better for you here so far.")}</span> : (
            <span {...hover(() => <VersusTip title={say("Your own trades compared")} names={[capital(SIDES[works.other]()), capital(SIDES[works.better]())]} change={say("Difference")} rows={compared(works.b, works.a)} />)}>
              <Fill parts={{ what: strong(SIDES[works.better]()), a: works.by === "avg" ? <Amount v={works.a.avg!} className="font-semibold" /> : strong(<Ltr>{pct(works.a.winRate)}</Ltr>), b: works.by === "avg" ? <Amount v={works.b.avg!} said={works.a.avg! >= 0} className="font-semibold" /> : strong(<Ltr>{pct(works.b.winRate)}</Ltr>), other: SIDES[works.other]() }}
                text={works.by === "avg" ? (works.a.avg! >= 0 && works.b.avg! < 0 ? say("What works better for you here: {what}. They made {a} on average; {other} lost {b}.") : say("What works better for you here: {what}. On average {a} a trade, against {b} for {other}."))
                  : say("What works better for you here: {what}. You won {a} of them, against {b} of {other}.")} />
            </span>
          )}
      </p>
    </div>
  );
}
/** Main coins are those with enough trades to compare. */
function PlaceTip({ all, coin }: { all: SourceTrade[]; coin: string }) {
  const main = [...sumsBy(all, t => t.coin)].filter(([, x]) => x.trades >= ENOUGH).sort((a, b) => b[1].net - a[1].net), at = main.findIndex(([c]) => c === coin), start = Math.max(0, Math.min(at - 2, main.length - 5));
  return (
    <div className="space-y-1.5">
      <p className="font-semibold">{say("Your main coins, by result")}</p>
      {main.slice(start, start + 5).map(([c, x], i) => (
        <p key={c} className={cn("flex items-center justify-between gap-6", c === coin ? "font-semibold" : "text-muted-foreground")}><span className="flex items-center gap-1.5"><Ltr className="w-4">{start + i + 1}</Ltr><CoinLogo symbol={c} size={14} /><bdi>{c}</bdi></span><Amount v={x.net} /></p>
      ))}
      <p className="text-muted-foreground">{say("Coins with {n} or more finished trades.", { n: ENOUGH })}</p>
    </div>
  );
}

// ── what the trader holds of it now ─────────────────────────────────────────
function Own({ coin }: { coin: string }) {
  const today = localDay(), { data } = useBalance(today, today), accounts = useNow(data?.accounts);
  if (!data?.connected && !accounts.length) return null;
  const held = accounts.flatMap(a => a.coins).filter(c => c.coin.toUpperCase() === coin || coinOf(`${c.coin}USDT`) === coin);
  const amount = held.reduce((a, c) => a + c.amount, 0), usd = held.reduce((a, c) => a + c.usd, 0), some = Math.abs(amount) > 1e-8;
  return <Figure label={say("You own now")} href="/assets" value={some ? <Worth v={usd} /> : <span className="text-muted-foreground">–</span>}
    sub={!some ? say("None of it right now") : amountsHidden() ? undefined : <Ltr>{`${amount.toLocaleString("en-US", { maximumSignificantDigits: 6 })} ${coin}`}</Ltr>} />;
}

// ── habits here and on the other coins ──────────────────────────────────────
function Habits({ coin, mine, others, picked, onPick, early }: { coin: string; mine: SourceTrade[]; others: SourceTrade[]; picked?: string[]; onPick: (k: string, add: boolean) => void; early: boolean }) {
  const names = useDimNames(), rows = habitLines(mine, others), any = anyHabit(mine, others), beside = any.elsewhere != null;
  const most = Math.max(0.01, ...rows.map(r => Math.max(r.share, beside ? r.elsewhere : 0)));
  if (!rows.length) return <p className="text-sm">{say("No habit showed in these trades. Well done.")}</p>;
  const bar = (v: number, own: boolean) => (
    <span className="flex items-center gap-1.5"><span aria-hidden className="h-2 flex-1"><span className="block h-full rounded-sm transition-[width] duration-300 motion-reduce:transition-none" style={{ width: `${v ? Math.max(1.5, (v / most) * 100) : 0}%`, background: own ? "var(--series-1)" : "hsl(var(--muted-foreground) / 0.45)" }} /></span><Ltr className={cn("w-9 text-end text-[11px]", !own && "text-muted-foreground")}>{pct(v)}</Ltr></span>
  );
  const tag = (way: HabitLine["way"]) => way && <span className="whitespace-nowrap rounded-full bg-muted px-1.5 text-[10px] leading-4 text-muted-foreground">{way === "more" ? say("More often here") : say("Less often here")}</span>;
  return (
    <div className="space-y-2">
      <p className="text-sm">
        <Fill parts={{ a: <Ltr className="font-semibold">{pct(any.share)}</Ltr>, b: <Ltr className="font-semibold">{pct(any.elsewhere)}</Ltr>, coin: <bdi dir="ltr">{coin}</bdi> }}
          text={beside ? say("A habit showed in {a} of your {coin} trades, and in {b} of your trades on other coins.") : say("A habit showed in {a} of your {coin} trades.")} />
      </p>
      {beside && <p className="flex flex-wrap gap-x-4 text-[11px] text-muted-foreground"><span className="flex items-center gap-1.5"><span aria-hidden className="h-2 w-3 rounded-sm" style={{ background: "var(--series-1)" }} /><bdi dir="ltr">{coin}</bdi></span><span className="flex items-center gap-1.5"><span aria-hidden className="h-2 w-3 rounded-sm bg-muted-foreground/45" />{say("Your other coins")}</span></p>}
      <ul className="-mx-1.5">
        {rows.map(r => {
          const on = !!picked?.includes(r.habit);
          return (
            <li key={r.habit}>
              <button type="button" aria-pressed={on} disabled={!r.here} onClick={e => onPick(r.habit, adds(e))}
                {...hover(() => { const here = sums(mine.filter(t => t.habits?.includes(r.habit))), rest = sums(mine.filter(t => !t.habits?.includes(r.habit))); return (
                  <VersusTip title={names("habit", r.habit)} names={[say("Without it"), say("With it")]} change={say("Difference")} rows={compared(rest, here)} hint={!r.here ? undefined : on ? say("Click again to clear") : say("Click to filter. Hold Ctrl to add.")} />); })}
                className={cn("grid w-full grid-cols-[minmax(0,42%)_minmax(0,1fr)_auto] items-center gap-3 rounded-md px-1.5 py-1.5 text-start text-xs transition-[background-color,opacity] enabled:hover:bg-muted", on && "bg-primary/10 ring-1 ring-inset ring-primary/60", picked?.length && !on && "opacity-50")}>
                <span className="min-w-0"><span className="block leading-4">{names("habit", r.habit)}</span>{tag(r.way)}</span>
                <span className="space-y-0.5">{bar(r.share, true)}{beside && bar(r.elsewhere, false)}</span>
                <span className="min-w-16 text-end text-sm font-semibold">{r.here ? <Amount v={r.net} /> : "–"}</span>
              </button>
            </li>
          );
        })}
      </ul>
      <p className="text-[11px] leading-4 text-muted-foreground">{say("The bars are shares of your trades. The amount is what those trades made or lost here. A trade counts under every habit it shows.")}{early && <> {say("It is too early to say whether these are really your habits or just chance.")}</>}</p>
    </div>
  );
}

// ── the trades ──────────────────────────────────────────────────────────────
function Trades({ list: rows, sort, onSort, names }: { list: SourceTrade[]; sort: { key: SortBy; down: boolean }; onSort: (s: { key: SortBy; down: boolean }) => void; names: ReturnType<typeof useDimNames> }) {
  const [, go] = useLocation();
  const head = (id: SortBy, label: string, end = true) => <th className={cn("px-2 py-1.5 font-medium", end ? "text-end" : "text-start")} aria-sort={ariaSort(sort, id)}><SortButton id={id} label={label} sort={sort} onSort={onSort} names={id === "habit"} /></th>;
  return (
    <div className="overflow-x-auto">
      <table ref={cards} className="cards w-full text-sm">
        <thead className="text-xs text-muted-foreground"><tr>{head("at", say("Opened"), false)}{head("amount", say("Amount"), false)}{head("held", say("Time held"))}{head("habit", say("Habit"), false)}{head("fees", say("Fees"))}{head("net", say("Net P&L"))}</tr></thead>
        <tbody>
          {rows.map(t => {
            const habit = namedHabit(t);
            return (
              <tr key={t.id} onClick={() => go(`/trade/${t.id}`)} {...hover(() => <TradeTip t={t} hint={say("Click to open the trade")} />)} className="cursor-pointer border-t border-border/60 hover:bg-muted/50">
                <td className="card-lead whitespace-nowrap px-2 py-1.5"><Link href={`/trade/${t.id}`} onClick={e => e.stopPropagation()} className="font-medium text-primary hover:underline">{when(t.at, { day: "numeric", month: "short", year: "numeric" })}</Link><span className="block text-[11px] leading-4 text-muted-foreground"><bdi dir="ltr">{t.symbol}</bdi> · {names("market", t.market.toLowerCase())}</span></td>
                <td className="px-2 py-1.5"><AmountSide value={worth(t)} side={names("side", t.side)} leverage={t.leverage} size={t.size ?? undefined} lots={t.lots} /></td>
                <td className="whitespace-nowrap px-2 py-1.5 text-end">{t.closedAt ? spanText(heldMs(t) / 60_000) : "–"}</td>
                <td className="px-2 py-1.5 text-muted-foreground">{habit ? names("habit", habit) : "–"}</td>
                <td className="whitespace-nowrap px-2 py-1.5 text-end">{t.liquidated && <Liquidated className="me-1" />}<Fees fees={t.fees} parts={t.feeParts} funding={t.funding}><Amount v={-t.fees} /></Fees></td>
                <td className="card-net whitespace-nowrap px-2 py-1.5 text-end font-semibold"><Amount v={t.net} /></td>
                <td className="card-sub md:hidden">{names("side", t.side)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
