import type { ReactNode } from "react";
import { Link, useLocation } from "wouter";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, ArrowUpRight, CircleCheck, Hourglass, Info, Layers } from "lucide-react";
import { Amount, moneyTone } from "@/components/Amount";
import { CoinLogo, coinOf } from "@/components/CoinLogo";
import { Fill } from "@/components/Fill";
import { hover } from "@/components/FollowTip";
import { credit, Out } from "@/components/MarketBits";
import { Ltr, pct } from "@/components/MoneyBoard";
import { PageHead, Panel, Switch, TD, TH, Tile } from "@/components/Panel";
import { AmountSide, SortButton, ariaSort, useSort } from "@/components/SortHead";
import { TipBox } from "@/components/Tips";
import TradeNotes from "@/components/TradeNotes";
import TradeWords from "@/components/TradeWords";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { coinPage } from "@/lib/coins";
import { amt, dollars, longAmounts, withMinus } from "@/lib/currency";
import { useDimNames } from "@/lib/dim-names";
import { getJson } from "@/lib/get-json";
import { useI18n } from "@/lib/i18n";
import { ago, listed, say, spanText, when, percent } from "@/lib/say";
import { sorted, type SortValue } from "@/lib/sort";
import { oneOf, useKept } from "@/lib/use-kept";
import { cards, fold } from "@/lib/cards";
import { cn } from "@/lib/utils";

/**
 * Open Trades, in the order a trader asks: how is it going, which one deserves a look, and what has holding on brought me
 * before? Beside it: what is usual for this trader, and the coins that left the account without a sale.
 * Numbers from GET /api/positions-view (api-python/traderboard/positions.py).
 */
interface Row {
  id: number; openedAt: string; symbol: string; exchange: string; market: string; side: "long" | "short"; leverage: number | null; entryPrice: number; quantity: number; lots: number | null;
  /** How much of it is still in the account, when a part has left. */
  part: number | null; size: number; price: number | null; /** The price and result come from the customer's own MetaTrader. */ told?: boolean; /** Or from a report, saved at this moment. */ asOf?: string | null; moved: number | null; fees: number; result: number | null; hoursOpen: number;
  /** Its column in "How long you keep a trade". */
  step: number; timesSize: number | null; usualSize: number | null; timesLoss: number | null; status: "normal" | "longer" | "held" | "unknown";
  note: string | null; mood: string | null; planFollowed: boolean | null; tags: string[];
}
interface Part { trades: number; wins: number; net: number }
interface Usual {
  market: string; winHours: number | null; limitHours: number | null; loseHours: number | null; size: number | null; loss: number | null; winners: number; trades: number;
  steps: Part[]; /** Up to column `step` the trades made money together, from it on they lost it. */ turn: { step: number; before: Part; after: Part } | null;
}
interface Gone { id: number; openedAt: string; symbol: string; exchange: string; quantity: number; size: number; went: "futures" | "sent" | null }
interface View { open: Row[]; size: number; result: number | null; priced: number; last: { id: number; symbol: string; net: number; closedAt: string } | null; usual: Usual[]; gone: Gone[]; by?: string; page?: string }

/** From this many times the usual on, a size or a loss is worth a look. */
const LARGE = 1.5;
/** More open trades than this start as a list. */
const CARDS = 8;
const price = (n: number) => dollars(n.toLocaleString("en-US", { maximumSignificantDigits: n >= 1000 ? 6 : 5 }));
const times = (x: number) => (x < 0.1 ? "< 0.1×" : `${(Math.round(x * 10) / 10).toLocaleString("en-US")}×`);
const span = (hours: number) => spanText(hours * 60);
const marketOf = (r: { market: string }) => r.market.toLowerCase();
/** The columns, as in STEPS of positions.py. */
const STEPS = [() => say("Under 15 min"), () => say("15 to 60 min"), () => say("1 to 4 hours"), () => say("4 to 24 hours"), () => say("1 to 3 days"), () => say("3 to 7 days"), () => say("Over a week")];
/** Where each of them ends, inside a sentence. */
const WITHIN = [() => say("15 minutes"), () => say("an hour"), () => say("4 hours"), () => say("a day"), () => say("3 days"), () => say("a week")];
const strong = (x: ReactNode) => <Ltr className="font-semibold">{x}</Ltr>;
const heading = "text-[10px] font-semibold uppercase tracking-wide text-primary";

/** What is out of the ordinary about an open trade. It says so, and nothing about closing it. */
const looks = (r: Row): string[] => [
  r.status === "held" && say("Open longer than usual"), r.timesSize != null && r.timesSize >= LARGE && say("Larger than usual"), r.timesLoss != null && r.timesLoss >= LARGE && say("Down more than your usual loss"),
].filter((x): x is string => !!x);

export default function Positions() {
  const { t } = useI18n();
  const { data, isLoading, isError, refetch } = useQuery<View>({ queryKey: ["positions-view"], queryFn: () => getJson("/api/positions-view"), staleTime: 5_000, refetchInterval: q => (q.state.data?.open.some(r => r.told && !r.asOf) ? 10_000 : 30_000) });
  const header = <PageHead icon={Layers} title={t("nav.positions")} question={say("How your open trades are doing, and what holding on has brought you before.")} />;
  if (isLoading) return <div className="space-y-3">{header}<Skeleton className="h-28 rounded-xl" /><Skeleton className="h-96 rounded-xl" /></div>;
  if (isError || !data) return (
    <div className="space-y-3">{header}
      <div className="space-y-2 rounded-xl border border-border bg-card p-4 text-sm"><p>{say("Your open trades could not be loaded.")}</p><Button size="sm" variant="outline" onClick={() => void refetch()}>{say("Try again")}</Button></div>
    </div>
  );
  const { open, usual } = data, main = [...usual].sort((a, b) => b.trades - a.trades)[0], known = usual.filter(u => u.trades > 0);
  if (!open.length && !usual.length) return (
    <div className="space-y-3">{header}
      <div className="rounded-xl border border-border bg-card p-8 text-center text-sm"><h2 className="font-semibold">{say("Nothing here yet")}</h2><p className="mx-auto mt-1 max-w-lg text-muted-foreground">{say("Connect your exchange, and your open trades appear here by themselves.")}</p><Link href="/import" className="mt-2 inline-block text-primary hover:underline">{say("Connect an exchange")}</Link></div>
    </div>
  );
  return (
    <div className="space-y-3 pb-10">
      {header}
      <div className="grid items-start gap-3 xl:grid-cols-[minmax(0,1fr)_19rem]">
        <div className="min-w-0 space-y-3">
          <Hero data={data} main={main} />
          {open.length > 0 && <OpenNow rows={open} usual={usual} />}
          {known.length > 0 && <Holding usual={known} open={open} />}
        </div>
        <aside className="min-w-0 space-y-3 xl:sticky xl:top-14">
          {known.length > 0 && <UsualCard usual={known} />}
          {data.gone.length > 0 && <GoneCard rows={data.gone} />}
          {open.length > 0 && <About data={data} />}
        </aside>
      </div>
    </div>
  );
}

// ── the one number, and three beside it ─────────────────────────────────────
function Hero({ data: { open, result, priced, size, last }, main }: { data: View; main?: Usual }) {
  const n = open.length, longest = open.reduce<Row | null>((a, r) => (!a || r.hoursOpen > a.hoursOpen ? r : a), null), look = open.filter(r => looks(r).length).length;
  const side = (s: Row["side"]) => open.filter(r => r.side === s).reduce((a, r) => a + r.size, 0), sides = ([["long", say("Long")], ["short", say("Short")]] as const).filter(([s]) => side(s) > 0);
  const lastTile = last && <Tile label={say("Your last trade")} value={<Amount v={last.net} />} note={<><bdi dir="ltr">{coinOf(last.symbol)}</bdi> · {ago(last.closedAt)}</>} href={`/trade/${last.id}`} tip={() => <TipBox title={<bdi>{last.symbol}</bdi>} lines={[{ name: say("Closed"), value: when(last.closedAt, { dateStyle: "medium", timeStyle: "short" }) }]} hint={say("Click to open the trade")} />} />;
  return (
    <section className="flex flex-wrap items-center gap-x-6 gap-y-3 rounded-xl border border-border bg-card p-4">
      <div className="min-w-32">
        <p className="text-xs text-muted-foreground">{n ? say("Result so far") : say("Open now")}</p>
        <p className="text-3xl font-bold leading-tight">{!n ? say("Nothing") : result == null ? "–" : <Amount v={result} />}</p>
        <p className="text-xs text-muted-foreground">{!n ? say("All your trades are closed.") : priced < n ? say("Known for {a} of {b}", { a: priced, b: n }) : say("[n|# open trade|# open trades]", { n })}</p>
      </div>
      <div className={cn("grid flex-1 gap-2 sm:grid-cols-[repeat(3,minmax(min-content,1fr))]", longAmounts() && "max-sm:basis-full")}>
        {n ? <>
          <Tile label={say("Worth when opened")} value={<Ltr>{amt(size)}</Ltr>} note={sides.map(([s, name], i) => <span key={s}>{i > 0 && " · "}<span className="whitespace-nowrap">{name} <Ltr>{amt(side(s))}</Ltr></span></span>)} />
          <Tile label={say("Worth a look")} value={<Ltr>{`${look} / ${n}`}</Ltr>} note={look ? say("Longer, larger or further down than usual for you.") : say("All of them look like your usual trades.")} />
          <Tile label={say("Open the longest")} value={span(longest!.hoursOpen)} note={<bdi dir="ltr">{coinOf(longest!.symbol)}</bdi>} />
        </> : <>
          {lastTile}
          {main?.winHours != null && <Tile label={say("Your usual winner")} value={span(main.winHours)} note={say("Half of them were closed within this time.")} />}
          {main?.turn && <Tile label={say("Holding on paid until about")} value={WITHIN[main.turn.step - 1]()} note={say("See below what came after.")} />}
        </>}
      </div>
    </section>
  );
}

// ── the open trades: the ones worth a look first ────────────────────────────
function OpenNow({ rows, usual }: { rows: Row[]; usual: Usual[] }) {
  const [way, setWay] = useKept<"cards" | "list" | null>("tb_open_way", null, oneOf(["cards", "list"] as const)), now = way ?? (rows.length > CARDS ? "list" : "cards");
  const by = (a: Row, b: Row) => looks(b).length - looks(a).length || b.hoursOpen - a.hoursOpen, look = rows.filter(r => looks(r).length).sort(by), rest = rows.filter(r => !looks(r).length).sort(by);
  const group = (title: string, note: string, list: Row[]) => list.length > 0 && (
    <div className="mt-3 first:mt-0">
      <p className="mb-2 text-xs"><b className="font-semibold">{title}</b> <Ltr className="text-muted-foreground">{list.length}</Ltr><span className="text-muted-foreground"> · {note}</span></p>
      <div className="grid gap-2 md:grid-cols-2">{list.map(r => <Card key={r.id} r={r} u={usual.find(x => x.market === r.market)} />)}</div>
    </div>
  );
  return (
    <Panel icon={Layers} title={say("Open now")} aside={<Switch<"cards" | "list"> value={now} options={[["cards", say("Cards")], ["list", say("List")]]} onChange={setWay} label={say("Open now")} />}>
      {now === "list" ? <OpenList rows={rows} /> : <>{group(say("Worth a look"), say("something is not as usual for you"), look)}{group(say("As usual"), say("in time, size and result"), rest)}</>}
    </Panel>
  );
}

function Card({ r, u }: { r: Row; u?: Usual }) {
  const names = useDimNames(), marks = looks(r), past = u?.steps[r.step];
  const fact = (label: string, value: ReactNode, note?: ReactNode) => <div className="min-w-0"><dt className="text-[11px] text-muted-foreground">{label}</dt><dd className="text-sm font-semibold">{value}</dd>{note && <dd className="text-[11px] leading-4 text-muted-foreground">{note}</dd>}</div>;
  return (
    <article className="group flex flex-col gap-3 rounded-lg border border-border bg-background/40 p-3">
      <header className="flex items-start gap-2.5">
        <CoinLogo symbol={r.symbol} size={30} className="" />
        <div className="min-w-0 flex-1">
          <p className="flex items-baseline gap-1.5"><Link href={coinPage(coinOf(r.symbol))} className="font-semibold hover:text-primary hover:underline"><bdi dir="ltr">{coinOf(r.symbol)}</bdi></Link><span className="text-xs text-muted-foreground">{names("side", r.side)}{(r.leverage ?? 1) > 1 && r.market !== "spot" && <> <Ltr>{r.leverage}x</Ltr></>}</span></p>
          <p className="truncate text-[11px] text-muted-foreground">{names("market", marketOf(r))} · {r.exchange === "manual" ? say("Added by hand") : names("exchange", r.exchange)}</p>
        </div>
        <div className="text-end leading-tight" {...(r.moved != null && { ...hover(() => <TipBox title={say("Result so far")} lines={[{ name: say("From the price"), value: <Amount v={r.size * r.moved!} /> }, { name: say("Fees so far"), value: <Amount v={-r.fees} /> }]} />) })}>
          <p className="text-lg font-bold">{r.result == null ? "–" : <Amount v={r.result} />}</p>
          {r.moved != null && <Ltr className={cn("text-[11px]", moneyTone(r.moved * 1e6))}>{withMinus(r.moved, percent((Math.abs(r.moved) * 100).toFixed(1)))}</Ltr>}
        </div>
      </header>
      {marks.length > 0 && <p className="flex flex-wrap gap-1.5">{marks.map(m => <span key={m} className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[11px] font-medium text-amber-800 dark:text-amber-300">{m}</span>)}</p>}
      <dl className="grid grid-cols-3 gap-2">
        {fact(say("Size"), <Ltr>{amt(r.size)}</Ltr>, r.part != null ? say("{p} of what you bought is still there", { p: pct(r.part) }) : r.timesSize != null ? <Fill text={say("{x} your usual")} parts={{ x: <Ltr>{times(r.timesSize)}</Ltr> }} /> : null)}
        {fact(say("Opened at"), <Ltr>{price(r.entryPrice)}</Ltr>, when(r.openedAt, { day: "numeric", month: "short" }))}
        {fact(say("Price now"), <Ltr>{r.price == null ? "–" : price(r.price)}</Ltr>)}
      </dl>
      <div>
        <p className="flex items-baseline justify-between gap-2 text-[11px] text-muted-foreground"><span>{say("Open for")} <b className="text-sm font-semibold text-foreground">{span(r.hoursOpen)}</b></span><span>{STEPS[r.step]()}</span></p>
        {u && <Strip steps={u.steps} at={r.step} />}
        {past && <p className="text-[11px] leading-4 text-muted-foreground">{past.trades ? <Fill parts={{ n: strong(past.trades.toLocaleString("en-US")), p: strong(pct(past.wins / past.trades)), v: <Amount v={past.net} className="font-semibold" /> }} text={say("You kept [n|# trade|# trades] this long before: {p} won, {v} together.")} /> : say("You have not kept a trade this long before.")}</p>}
      </div>
      <footer className="mt-auto grid grid-cols-2 gap-2 border-t border-border pt-2 text-[11px] text-muted-foreground">
        <div><span className="mb-0.5 block">{say("On plan?")}</span><TradeWords id={r.id} symbol={r.symbol} mood={r.mood} planFollowed={r.planFollowed} part="plan" /></div>
        <div><span className="mb-0.5 block">{say("Mood")}</span><TradeWords id={r.id} symbol={r.symbol} mood={r.mood} planFollowed={r.planFollowed} part="mood" /></div>
        <div className="col-span-2 flex min-h-6 items-center justify-between gap-2"><TradeNotes id={r.id} symbol={r.symbol} tags={r.tags} note={r.note} suggestions={[]} /><Link href={`/trade/${r.id}`} className="inline-flex items-center gap-0.5 whitespace-nowrap font-semibold text-primary hover:underline">{say("Details")}<ArrowRight aria-hidden className="h-3 w-3 rtl:rotate-180" /></Link></div>
      </footer>
    </article>
  );
}

/** The seven columns of "How long you keep a trade" as a line: green where such trades made money before, red where they lost it. */
function Strip({ steps, at }: { steps: Part[]; at: number }) {
  return (
    <span className="my-1.5 grid grid-cols-7 gap-0.5" {...hover(() => <TipBox title={say("Your finished trades, by time open")} lines={steps.flatMap((s, i) => (s.trades ? [{ name: STEPS[i](), value: <Amount v={s.net} />, strong: i === at }] : []))} />)}>
      {steps.map((s, i) => <span key={i} className={cn("h-1.5 first:rounded-s-full last:rounded-e-full", i === at ? "outline outline-2 outline-offset-1 outline-foreground/70" : "opacity-45")} style={{ background: !s.trades ? "hsl(var(--muted-foreground) / .35)" : s.net >= 0 ? "var(--up-500)" : "var(--down-500)" }} />)}
    </span>
  );
}

const SORTS = ["coin", "size", "price", "result", "held", "usual"] as const;
type SortBy = (typeof SORTS)[number];
function OpenList({ rows }: { rows: Row[] }) {
  const [, go] = useLocation(), names = useDimNames(), [sort, setSort] = useSort<SortBy>("tb_sort_open", SORTS, { key: "size", down: true });
  const of: Record<SortBy, (r: Row) => SortValue> = { coin: r => coinOf(r.symbol), size: r => r.size, price: r => r.moved, result: r => r.result, held: r => r.hoursOpen, usual: r => looks(r).length };
  const head = (id: SortBy, label: string, end = true) => <th aria-sort={ariaSort(sort, id)} className={cn(TH, end ? "text-end" : "text-start")}><SortButton id={id} label={label} sort={sort} onSort={setSort} names={id === "coin"} /></th>;
  return (
    <div className="-mx-4 -mb-2 overflow-x-auto">
      <table ref={cards} className="cards w-full text-sm">
        <thead className="text-xs text-muted-foreground"><tr className="border-b border-border">{head("coin", say("Coin"), false)}{head("size", say("Size"), false)}{head("price", say("Price"))}{head("result", say("Result so far"))}{head("held", say("Open for"))}{head("usual", say("Worth a look"), false)}</tr></thead>
        <tbody>
          {sorted(rows, of[sort.key], sort.down).map(r => (
            <tr key={r.id} onClick={() => go(`/trade/${r.id}`)} className="cursor-pointer border-b border-border/60 last:border-0 hover:bg-muted/40">
              <td className={TD}><span className="flex items-center gap-2.5"><CoinLogo symbol={r.symbol} size={24} className="" /><span><Link href={coinPage(coinOf(r.symbol))} onClick={e => e.stopPropagation()} className="font-semibold hover:text-primary hover:underline"><bdi dir="ltr">{coinOf(r.symbol)}</bdi></Link><span className="block whitespace-nowrap text-[11px] leading-4 text-muted-foreground">{names("market", marketOf(r))} · {r.exchange === "manual" ? say("Added by hand") : names("exchange", r.exchange)}</span></span></span></td>
              <td className={TD}><AmountSide value={r.size} side={names("side", r.side)} leverage={r.market === "spot" ? 1 : r.leverage} size={r.quantity} lots={r.lots} /></td>
              <td className={cn(TD, "whitespace-nowrap text-end")}><Ltr className="block font-medium">{r.price == null ? "–" : price(r.price)}</Ltr><span className="block text-[11px] leading-4 text-muted-foreground"><Fill text={say("from {p}")} parts={{ p: <Ltr>{price(r.entryPrice)}</Ltr> }} /></span></td>
              <td className={cn(TD, "card-net whitespace-nowrap text-end")}>{r.result == null ? "–" : <><Amount v={r.result} className="font-semibold" /><Ltr className={cn("block text-[11px] leading-4", moneyTone(r.moved! * 1e6))}>{withMinus(r.moved!, percent((Math.abs(r.moved!) * 100).toFixed(1)))}</Ltr></>}</td>
              <td className={cn(TD, "whitespace-nowrap text-end font-medium")}>{span(r.hoursOpen)}</td>
              <td className={cn(TD, "card-wide min-w-32 text-[11px] leading-4 text-amber-800 dark:text-amber-300")}>{looks(r).map(x => <span key={x} className="block">{x}</span>)}</td>
              {/* On a phone a tap on the row opens it in its place. */}
              <td className="card-link md:hidden"><Link href={`/trade/${r.id}`} aria-label={say("Open this trade")} className="inline-block text-primary"><ArrowUpRight className="h-4 w-4 rtl:-scale-x-100" /></Link></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// ── what holding on has brought ─────────────────────────────────────────────
const HEIGHT = 170;
function Holding({ usual, open }: { usual: Usual[]; open: Row[] }) {
  const names = useDimNames(), list = [...usual].sort((a, b) => b.trades - a.trades), [kept, setKept] = useKept<string | null>("tb_open_market", null, x => (typeof x === "string" ? x : null));
  const u = list.find(x => x.market === kept) ?? list[0], { steps, turn } = u, here = open.filter(r => r.market === u.market);
  const high = Math.max(0, ...steps.map(s => s.net)), low = Math.max(0, ...steps.map(s => -s.net)), all = high + low || 1, best = steps.reduce((a, s, i) => (s.net > steps[a].net ? i : a), 0);
  const bar = (s: Part) => <span aria-hidden className={cn("w-3/5 max-w-14", s.net > 0 ? "rounded-t" : "rounded-b")} style={{ height: Math.max(2, (Math.abs(s.net) / all) * HEIGHT), background: s.net > 0 ? "var(--up-600)" : "var(--down-600)" }} />;
  return (
    <Panel folds icon={Hourglass} title={say("How long you keep a trade, and what it brings")} aside={list.length > 1 && <Switch value={u.market} options={list.map(x => [x.market, names("market", marketOf(x))] as const)} onChange={setKept} label={say("Market")} />}>
      <p className="text-sm">
        {turn ? <Fill parts={{ t: <b className="font-semibold">{WITHIN[turn.step - 1]()}</b>, a: <Amount v={turn.before.net} className="font-semibold" />, b: <Amount v={turn.after.net} className="font-semibold" />, n: strong(turn.after.trades.toLocaleString("en-US")) }} text={say("Trades you closed within {t} made {a} together. The {n} you kept longer gave back {b}.")} />
          : steps[best].net > 0 && steps[best].trades >= 5 ? <Fill parts={{ t: <b className="font-semibold">{STEPS[best]()}</b>, a: <Amount v={steps[best].net} className="font-semibold" /> }} text={say("Your best time: {t}, with {a} together.")} />
          : say("With more finished trades you will see here how long works best for you.")}
      </p>
      <div className="-mx-1 mt-3 overflow-x-auto px-1">
        <div className="grid min-w-[36rem] grid-cols-7">
          {steps.map((s, i) => {
            const now = here.filter(r => r.step === i);
            return (
              <div key={i} className={cn("flex flex-col items-center text-center", turn?.step === i && "border-s border-dashed border-muted-foreground/60")}
                {...(s.trades > 0 && hover(() => <TipBox title={STEPS[i]()} lines={[{ name: say("Average per trade"), value: <Amount v={s.net / s.trades} /> }, { name: say("Winners"), value: s.wins }, { name: say("Losers"), value: s.trades - s.wins }]} />))}>
                <span className="flex w-full flex-col items-center justify-end gap-1" style={{ height: (high / all) * HEIGHT + 20 }}>{s.net > 0 && <><Amount v={s.net} className="text-xs font-semibold" />{bar(s)}</>}</span>
                <span aria-hidden className="block h-px w-full bg-border" />
                <span className="flex w-full flex-col items-center gap-1" style={{ height: (low / all) * HEIGHT + (low ? 20 : 4) }}>{s.net < 0 && <>{bar(s)}<Amount v={s.net} className="text-xs font-semibold" /></>}</span>
                <span className="mt-1 text-xs font-medium">{STEPS[i]()}</span>
                <span className="text-[11px] leading-4 text-muted-foreground">{s.trades ? <>{say("[n|# trade|# trades]", { n: s.trades })}<span className="block">{say("{p} won", { p: pct(s.wins / s.trades) })}</span></> : "–"}</span>
                {now.length > 0 && <span className="mt-1.5 flex flex-wrap justify-center gap-1 rounded-full bg-muted px-1.5 py-1" {...hover(() => <TipBox title={say("Open now")} lines={now.slice(0, 8).map(r => ({ name: <bdi>{coinOf(r.symbol)}</bdi>, value: span(r.hoursOpen) }))} />)}>{now.slice(0, 4).map(r => <CoinLogo key={r.id} symbol={r.symbol} size={16} className="" />)}{now.length > 4 && <Ltr className="text-[11px]">+{now.length - 4}</Ltr>}</span>}
              </div>
            );
          })}
        </div>
      </div>
      <p className="mt-3 text-[11px] text-muted-foreground">{here.length > 0 ? say("From your finished trades, after fees. The coins below the columns are your open trades.") : say("From your finished trades, after fees.")}</p>
    </Panel>
  );
}

// ── beside it ───────────────────────────────────────────────────────────────
const Side = ({ title, count, children }: { title: string; count?: number; children: ReactNode }) => <section ref={fold} className="fold space-y-2 rounded-xl border border-border bg-card p-3"><h2 className={heading}>{title}{count != null && <Ltr className="ms-1.5 text-muted-foreground">{count}</Ltr>}</h2>{children}</section>;
const Line = ({ name, children }: { name: ReactNode; children: ReactNode }) => <div className="flex items-baseline justify-between gap-3 text-xs"><dt className="min-w-0 text-muted-foreground">{name}</dt><dd className="shrink-0 font-semibold">{children}</dd></div>;

function UsualCard({ usual }: { usual: Usual[] }) {
  const names = useDimNames(), list = [...usual].sort((a, b) => b.trades - a.trades);
  return (
    <Side title={say("Your usual trade")}>
      {list.map(u => (
        <dl key={u.market} className="space-y-1 border-t border-border pt-2 first-of-type:border-0 first-of-type:pt-0">
          <p className="text-xs font-semibold">{names("market", marketOf(u))} <span className="font-normal text-muted-foreground">· {say("[n|# finished trade|# finished trades]", { n: u.trades })}</span></p>
          {u.limitHours == null ? <p className="text-[11px] text-muted-foreground">{say("Known from 10 winning trades on. You have {n} so far.", { n: u.winners })}</p> : <>
            <Line name={say("Half of the winners closed within")}>{span(u.winHours!)}</Line>
            <Line name={say("9 in 10 winners closed within")}>{span(u.limitHours)}</Line>
            {u.loseHours != null && <Line name={say("Half of the losers closed within")}>{span(u.loseHours)}</Line>}
          </>}
          {u.size != null && <Line name={say("Usual size")}><Ltr>{amt(u.size)}</Ltr></Line>}
          {u.loss != null && <Line name={say("Usual loss")}><Amount v={-u.loss} /></Line>}
        </dl>
      ))}
    </Side>
  );
}

const WENT = { futures: () => say("Moved to your futures account"), sent: () => say("Sent to somebody"), other: () => say("Swapped, or moved elsewhere") };
const FEW = 8;
function GoneCard({ rows }: { rows: Gone[] }) {
  const [all, setAll] = useKept("tb_gone_all", false, x => (typeof x === "boolean" ? x : null)), list = sorted(rows, g => g.size, true);
  return (
    <Side title={say("Left your account")} count={rows.length}>
      <p className="text-[11px] leading-4 text-muted-foreground">{say("Bought and never sold, but not there any more. They do not count as open.")}</p>
      <ul>
        {list.slice(0, all ? undefined : FEW).map(g => (
          <li key={g.id}>
            <Link href={`/trade/${g.id}`} className="flex items-center gap-2 rounded py-1.5 hover:bg-muted/50" {...hover(() => <TipBox title={<bdi>{g.symbol}</bdi>} lines={[{ name: say("Bought on"), value: when(g.openedAt, { dateStyle: "medium" }) }, { name: say("Coins"), value: <Ltr>{g.quantity.toLocaleString("en-US", { maximumSignificantDigits: 7 })}</Ltr> }]} hint={say("Know what it was sold for? Click and add the price.")} />)}>
              <CoinLogo symbol={g.symbol} size={20} className="" />
              <span className="min-w-0 flex-1"><bdi dir="ltr" className="block text-xs font-semibold leading-4">{coinOf(g.symbol)}</bdi><span className="block truncate text-[11px] leading-4 text-muted-foreground">{WENT[g.went ?? "other"]()}</span></span>
              <Ltr className="text-xs font-semibold">{amt(g.size)}</Ltr>
            </Link>
          </li>
        ))}
      </ul>
      {rows.length > FEW && <button type="button" onClick={() => setAll(!all)} className="text-xs font-semibold text-primary hover:underline">{all ? say("Show fewer") : say("Show all {n}", { n: rows.length })}</button>}
    </Side>
  );
}

function About({ data }: { data: View }) {
  const saved = data.open.flatMap(r => r.asOf ?? []).sort()[0];
  const unpriced = [...new Set(data.open.filter(r => r.result == null).map(r => coinOf(r.symbol)))];
  const line = (Icon: typeof Info, good: boolean, children: ReactNode) => <p className="flex gap-2 text-xs text-muted-foreground"><Icon aria-hidden className={cn("mt-0.5 h-3.5 w-3.5 shrink-0", good && "text-emerald-600 dark:text-emerald-400")} /><span>{children}</span></p>;
  return (
    <Side title={say("About these numbers")}>
      {saved && line(Info, true, say("Prices and results of MetaTrader trades are those of your report, saved {day}.", { day: when(saved, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) }))}
      {data.open.some(r => r.told && !r.asOf) && line(CircleCheck, true, say("Prices and results of MetaTrader trades come live from your own MetaTrader."))}
      {data.by && line(CircleCheck, true, <>{say("Prices now")}: <Out href={data.page!}>{credit(data.by)}</Out></>)}
      {line(CircleCheck, true, say("The result so far is after the fees paid until now. It joins your net P&L when the trade closes."))}
      {unpriced.length > 0 && line(Info, false, say("No price could be read for: {coins}.", { coins: listed(unpriced) }))}
    </Side>
  );
}
