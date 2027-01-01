import { useState, type ReactNode } from "react";
import { Link } from "wouter";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { CartesianGrid, Line, LineChart, ReferenceArea, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { CalendarDays, Coins, Compass, Globe, HeartPulse, Newspaper, PieChart, RadioTower } from "lucide-react";
import { Amount } from "@/components/Amount";
import { CoinLogo } from "@/components/CoinLogo";
import { coinPage } from "@/lib/coins";
import { Move, Out, spanName, credit } from "@/components/MarketBits";
import DateChooser from "@/components/DateChooser";
import { Fill } from "@/components/Fill";
import { CURSOR, hover, tipOf } from "@/components/FollowTip";
import { Label as Explain } from "@/components/Info";
import { LiveSince } from "@/components/Live";
import { SeeAlso, Story, useNews } from "@/components/NewsBits";
import { PageHead, Panel, ShareBar, Switch, TD, TH, Tile } from "@/components/Panel";
import { ariaSort, SortButton, useSort } from "@/components/SortHead";
import { TipBox } from "@/components/Tips";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { amt, dollars } from "@/lib/currency";
import { addDays, datesQuery, localDay } from "@/lib/dates";
import { getJson } from "@/lib/get-json";
import { useI18n } from "@/lib/i18n";
import { beside, moodBefore, short, SPANS, story, type Mood, type Span } from "@/lib/market-parts";
import { listed, say, when, percent } from "@/lib/say";
import { sorted } from "@/lib/sort";
import { useDates } from "@/lib/use-dates";
import { cards } from "@/lib/cards";
import { cn } from "@/lib/utils";

/**
 * Market Fundamentals: "How big is the market, where does the money move, and how do I trade in it?" It describes what
 * happened and never says buy or sell. GET /api/market and /api/market/you (api-python/traderboard/market.py).
 */
type Changes = Record<Span, number | null>;
interface Part { size: number; share: number; change: Changes; shareChange: Changes; week: number[] }
type GroupId = "all" | "btc" | "alt" | "alt3" | "small";
type PartId = "btc" | "eth" | "big" | "dollars" | "small";
interface YourCoin { symbol: string; name: string; rank: number; price: number; size: number; change: Changes; trades: number; net: number; held: number }
interface MarketData {
  groups: Record<GroupId, Part>; parts: Record<PartId, Part>; bigNames: string[]; coins: number;
  /** Who gave the sizes and prices, and when, on the server's clock, where it is `now`. */
  by: string; readAt: number; now: number; /** How often it is read, in seconds. */ every: number;
  sources: { name: string; page: string; /** Bitcoin's price there. */ bitcoin: number | null; readAt: number | null; works: boolean; shown: boolean }[];
  moodBy: string; otherMood: { value: number; name: string } | null; /** How many of the biggest coins rose in 24 hours. */ rising: { up: number; of: number };
  mood: Mood[]; yours: YourCoin[]; unlisted: number; yourDays: number; dates: { date: string; event: string; impact: "high" | "medium" }[];
}
interface Line3 { key: string; trades: number; wins: number; net: number }
interface You { finished: number; week: Line3[]; side: Line3[]; mood: Line3[]; now: { change: number | null; week: string | null; mood: string | null }; known: boolean; trend: number }

const Ltr = ({ children, className }: { children: ReactNode; className?: string }) => <bdi dir="ltr" className={cn("tabular-nums", className)}>{children}</bdi>;
const pct = (v: number, digits = 1) => percent((Math.abs(v) * 100).toFixed(digits));
const large = (n: number) => <Ltr>{dollars(short(n))}</Ltr>;
const at = (d: string) => d + "T12:00:00Z";

export default function Fundamentals() {
  const { t } = useI18n(), [span, setSpan] = useState<Span>("week");
  const { data, isLoading, refetch, dataUpdatedAt } = useQuery<MarketData>({ queryKey: ["market"], queryFn: () => getJson("/api/market"), staleTime: 15_000, refetchInterval: 20_000, refetchOnWindowFocus: "always" });
  const from = data?.sources.find(s => s.shown);
  return (
    <div className="space-y-3 pb-10">
      <PageHead icon={Globe} title={t("nav.fundamentals")} question={say("How big the market is, where the money is moving, and how you trade in it.")}>
        {data && (
          <span className="flex flex-col items-end gap-0.5">
            <LiveSince age={(data.now - data.readAt) / 1000} got={dataUpdatedAt} within={data.every + 2 * 60} />
            {from && <bdi dir="ltr" className="text-[11px] text-muted-foreground"><Out href={from.page}>{credit(from.name)}</Out></bdi>}
          </span>
        )}
        <Switch label={say("Compare with")} value={span} onChange={s => setSpan(s)} options={SPANS.map(s => [s, spanName(s)] as const)} />
      </PageHead>
      {isLoading ? <><Skeleton className="h-32 rounded-xl" /><Skeleton className="h-72 rounded-xl" /></> : !data ? (
        <div role="alert" className="flex flex-wrap items-center gap-3 rounded-xl border border-border bg-card p-4 text-sm"><p className="flex-1">{say("The market can't be read right now. Your own numbers below still work.")}</p><Button size="sm" variant="outline" onClick={() => refetch()}>{say("Try again")}</Button></div>
      ) : <Today data={data} span={span} />}
      <div className="grid items-start gap-3 xl:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="min-w-0 space-y-3">
          {data && <Where data={data} span={span} />}
          <BigNews />
          <YouInMarket />
        </div>
        {data && <aside className="min-w-0 space-y-3"><MoodPanel data={data} /><BigDates dates={data.dates} /></aside>}
      </div>
      {data && <YourCoins data={data} span={span} />}
      {data && <Sources data={data} />}
      <p className="text-[11px] leading-4 text-muted-foreground">
        {say("This page describes what happened. It is not advice to buy or sell.")}{" "}
      </p>
    </div>
  );
}

// ── the market in two sentences ─────────────────────────────────────────────
function Today({ data, span }: { data: MarketData; span: Span }) {
  const { all, btc } = data.groups, change = all.change[span], s = story(change, btc.shareChange[span], span), next = data.dates[0], mood = data.mood[data.mood.length - 1];
  const p = <Move v={change} className="font-semibold" />, share = <Ltr className="font-semibold">{pct(btc.share)}</Ltr>;
  return (
    <section className="grid items-center gap-x-6 gap-y-3 rounded-xl border border-border bg-card p-4 lg:grid-cols-[auto_minmax(0,1fr)]">
      <div>
        <p className="text-xs text-muted-foreground"><Explain term="marketCap">{say("The whole market is worth")}</Explain></p>
        <p className="text-3xl font-bold leading-tight">{large(all.size)}</p>
        <p className="text-sm"><Move v={change} /> <span className="text-xs text-muted-foreground">{spanName(span)}</span></p>
      </div>
      <div className="space-y-3">
        <p className="max-w-3xl text-base leading-snug">
          {s.market && <Fill text={s.market === "still" ? say("The whole market barely moved.") : s.market === "up" ? say("The whole market grew: {p}.") : say("The whole market shrank: {p}.")} parts={{ p }} />}{" "}
          {s.share && <Fill text={s.share === "still" ? say("Bitcoin and the other coins moved about the same. Its share stays near {s}.")
            : s.share === "up" ? say("Bitcoin did better than the other coins, so its share rose to {s}.") : say("The other coins did better than Bitcoin, so its share slipped to {s}.")} parts={{ s: share }} />}
        </p>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <Tile label={<Explain wrap term="dominance">{say("Bitcoin's share")}</Explain>} value={<Ltr>{pct(btc.share)}</Ltr>} note={<Move v={btc.shareChange[span]} points />} />
          <Tile label={say("Dollar coins")} value={<Ltr>{pct(data.parts.dollars.share)}</Ltr>} note={say("of the market, waiting in dollars")} />
          {mood && <Tile label={say("Mood of the market")} value={<Ltr>{mood.value}/100</Ltr>} note={say(mood.name)} />}
          {next && <Tile label={say("Next big date")} value={when(at(next.date), { month: "short", day: "numeric", timeZone: "UTC" })} note={say(next.event)} />}
        </div>
      </div>
    </section>
  );
}

// ── where the money is ──────────────────────────────────────────────────────
const PAINT: Record<PartId, string> = { btc: "var(--series-1)", eth: "var(--series-2)", big: "var(--series-3)", small: "var(--series-4)", dollars: "hsl(var(--muted-foreground))" };
function Spark({ line }: { line: number[] }) {
  if (line.length < 2) return null;
  const low = Math.min(...line), high = Math.max(...line), y = (v: number) => (high > low ? 21 - ((v - low) / (high - low)) * 18 : 12);
  return <svg aria-hidden viewBox="0 0 84 24" className="ms-auto h-6 w-[84px]"><polyline fill="none" stroke="var(--series-1)" strokeWidth="1.5" strokeLinejoin="round" points={line.map((v, i) => `${((i / (line.length - 1)) * 82 + 1).toFixed(1)},${y(v).toFixed(1)}`).join(" ")} /></svg>;
}
function Where({ data, span }: { data: MarketData; span: Span }) {
  const partName: Record<PartId, string> = { btc: say("Bitcoin"), eth: say("Ethereum"), big: say("Other big coins"), small: say("Smaller coins"), dollars: say("Dollar coins") };
  // `tag`: what TradingView calls it, for those who know it from there.
  const rows: { id: string; name: string; about: string; tag?: string; part: Part }[] = [
    { id: "all", name: say("The whole market"), about: say("Every coin together."), tag: "TOTAL", part: data.groups.all },
    { id: "btc", name: say("Bitcoin"), about: say("The biggest coin. Its share shows how much of the money sits in it."), tag: "BTC · BTC.D", part: data.groups.btc },
    { id: "alt", name: say("Without Bitcoin"), about: say("Every coin except Bitcoin."), tag: "TOTAL2", part: data.groups.alt },
    { id: "alt3", name: say("Without Bitcoin and Ethereum"), about: say("Every coin except the two biggest."), tag: "TOTAL3", part: data.groups.alt3 },
    { id: "small", name: say("Outside the ten biggest"), about: say("The smaller coins. They usually move the most, up and down."), tag: "OTHERS · OTHERS.D", part: data.groups.small },
    { id: "dollars", name: say("Dollar coins"), about: say("Coins worth one dollar each, such as USDT. People keep money in them between trades."), part: data.parts.dollars },
  ];
  const keys: PartId[] = ["btc", "eth", "big", "small", "dollars"];
  return (
    <Panel folds icon={PieChart} title={say("Where the money is")} note={say("The rows overlap: each one leaves out a little more of the biggest coins.")}>
      <div className="flex h-3 gap-0.5 overflow-hidden rounded-full" role="img" aria-label={listed(keys.map(k => `${partName[k]} ${pct(data.parts[k].share)}`))}>
        {keys.map(k => <span key={k} style={{ width: `${data.parts[k].share * 100}%`, background: PAINT[k] }} {...hover(() => (
          <TipBox title={partName[k]} sub={k === "big" ? listed(data.bigNames) : undefined} lines={[{ name: say("Worth"), value: large(data.parts[k].size) }, { name: say("Share of the market"), value: <Ltr>{pct(data.parts[k].share)}</Ltr> }, { name: spanName(span), value: <Move v={data.parts[k].change[span]} /> }]} />
        ))} />)}
      </div>
      <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs">
        {keys.map(k => <li key={k} className="inline-flex items-center gap-1.5"><span aria-hidden className="h-2 w-2 rounded-full" style={{ background: PAINT[k] }} />{partName[k]} <Ltr className="font-semibold">{pct(data.parts[k].share)}</Ltr></li>)}
      </ul>
      <div className="-mx-4 mt-3 overflow-x-auto">
        <table ref={cards} className="cards w-full text-sm">
          <thead className="text-xs text-muted-foreground"><tr className="border-b border-border">
            <th className={cn(TH, "text-start")}>{say("Part of the market")}</th><th className={cn(TH, "text-end")}>{say("Worth")}</th>
            {SPANS.map(s => <th key={s} className={cn(TH, "whitespace-nowrap text-end", s === span && "font-semibold text-foreground")}>{spanName(s)}</th>)}
            <th className={cn(TH, "text-end")}>{say("Share of the market")}</th><th className={cn(TH, "whitespace-nowrap text-end")}>{say("Last 7 days")}</th>
          </tr></thead>
          <tbody>
            {rows.map(({ id, name, about, tag, part }) => (
              <tr key={id} className="border-b border-border/60 last:border-0 hover:bg-muted/30" {...hover(() => (
                <TipBox title={name} sub={about} lines={[{ name: say("Worth"), value: large(part.size) }, { name: say("Share of the market"), value: <Ltr>{pct(part.share)}</Ltr> },
                  id !== "all" && { name: say("Change of its share, in points"), value: <Move v={part.shareChange[span]} points /> }, !!tag && { name: say("On TradingView"), value: <Ltr>{tag}</Ltr> }]} />
              ))}>
                <td className={TD}><span className="font-medium">{name}</span></td>
                <td className={cn(TD, "card-net text-end font-semibold")}>{large(part.size)}</td>
                {SPANS.map(s => <td key={s} className={cn(TD, "text-end", s === span && "font-semibold")}><Move v={part.change[s]} /></td>)}
                <td className={cn(TD, "whitespace-nowrap text-end")}><Ltr>{pct(part.share)}</Ltr>{id !== "all" && <span className="block text-[11px] leading-4"><Move v={part.shareChange[span]} points /></span>}</td>
                <td className={TD}><Spark line={part.week} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-[11px] text-muted-foreground">{say("Worked out from the {n} biggest coins. The 7 and 30 days go by prices, so coins made since then are not counted as growth.", { n: data.coins })}</p>
    </Panel>
  );
}

// ── how the customer trades in it ───────────────────────────────────────────
/** Fewer trades than this on a side, and no conclusion is drawn. */
const MIN_COMPARE = 5;
function YouInMarket() {
  const [dates, setDates] = useDates(), q = datesQuery(dates);
  const { data, isError, refetch } = useQuery<You>({ queryKey: ["market-you", q], queryFn: () => getJson(`/api/market/you?${q}`), placeholderData: keepPreviousData });
  const weekName = (k: string) => (k === "rising" ? say("Rising") : k === "falling" ? say("Falling") : say("Barely moved"));
  const block = (title: string, rows: Line3[], label: (k: string) => string, now?: string | null) => {
    const most = Math.max(...rows.map(r => Math.abs(r.net / r.trades)), 0);
    return rows.length > 0 && (
      <div className="min-w-0 rounded-lg bg-muted/40 p-3">
        <h3 className="text-sm font-semibold">{title}</h3><p className="text-[11px] text-muted-foreground">{say("Average trade")}</p>
        <ul className="mt-2 space-y-2">
          {rows.map(r => (
            <li key={r.key} className={cn(r.trades < MIN_COMPARE && "opacity-60")} {...hover(() => <TipBox title={label(r.key)} lines={[{ name: say("Trades"), value: <Ltr>{r.trades}</Ltr> }, { name: say("Win rate"), value: <Ltr>{pct(r.wins / r.trades, 0)}</Ltr> }, { name: say("Average trade"), value: <Amount v={r.net / r.trades} /> }, { name: say("Net P&L"), value: <Amount v={r.net} />, strong: true }]} />)}>
              <ShareBar name={<>{label(r.key)}{now === r.key && <span className="ms-1.5 rounded-full bg-primary/10 px-1.5 py-0.5 text-[10px] font-semibold text-primary">{say("now")}</span>}</>} v={r.net / r.trades} most={most} value={<Amount v={r.net / r.trades} />} />
              <p className="mt-0.5 text-[11px] text-muted-foreground">{say("[n|# trade|# trades]", { n: r.trades })} · {say("{n}% won", { n: Math.round((r.wins / r.trades) * 100) })}</p>
            </li>
          ))}
        </ul>
      </div>
    );
  };
  const side = (k: string) => data?.side.find(s => s.key === k), a = side("with"), b = side("against"), now = data?.week.find(w => w.key === data.now.week);
  return (
    <Panel folds icon={Compass} title={say("You and the market")} note={say("Your finished trades, by what Bitcoin did in the week before you opened them.")} aside={<DateChooser value={dates} onChange={setDates} />}>
      {!data ? isError ? <div role="alert" className="flex flex-wrap items-center gap-3 text-sm"><p className="flex-1">{say("That did not work. Please try again.")}</p><Button size="sm" variant="outline" onClick={() => refetch()}>{say("Try again")}</Button></div>
        : <Skeleton className="h-40 rounded-lg" /> : !data.finished ? <p className="text-sm text-muted-foreground">{say("No finished trades")}</p>
        : !data.known ? <p className="text-sm text-muted-foreground">{say("Bitcoin's prices can't be read right now. Please try again later.")}</p> : <>
          <p className="mb-3 text-sm">
            {a && b && a.trades >= MIN_COMPARE && b.trades >= MIN_COMPARE && <Fill text={say("In Bitcoin's direction, your trades averaged {a}. Against it, {b}.")} parts={{ a: <Amount v={a.net / a.trades} className="font-semibold" />, b: <Amount v={b.net / b.trades} className="font-semibold" /> }} />}{" "}
            {now && now.trades >= MIN_COMPARE && <Fill text={data.now.week === "rising" ? say("Bitcoin is rising now. After weeks like this, your average trade was {v}.") : data.now.week === "falling" ? say("Bitcoin is falling now. After weeks like this, your average trade was {v}.") : say("Bitcoin barely moves now. After weeks like this, your average trade was {v}.")} parts={{ v: <Amount v={now.net / now.trades} className="font-semibold" /> }} />}
          </p>
          <div className="grid items-start gap-3 md:grid-cols-3">
            {block(say("Bitcoin the week before"), data.week, weekName, data.now.week)}
            {block(say("Your direction"), data.side, k => (k === "with" ? say("With Bitcoin") : say("Against Bitcoin")))}
            {block(say("Mood on that day"), data.mood, k => say(k), data.now.mood)}
          </div>
          <p className="mt-2 text-[11px] text-muted-foreground">{say("Rising or falling means {n}% or more in the 7 days before. A few trades are a hint, not a rule.", { n: Math.round(data.trend * 100) })}</p>
        </>}
    </Panel>
  );
}

// ── the customer's own coins ────────────────────────────────────────────────
function YourCoins({ data, span }: { data: MarketData; span: Span }) {
  const [sort, setSort] = useSort("tb_market_coins", ["coin", "price", "day", "week", "month", "btc", "share", "net", "held"] as const, { key: "net", down: true });
  const { all, btc } = data.groups, held = data.yours.some(c => c.held > 0), against = (c: YourCoin) => (c.symbol === "BTC" ? null : beside(c.change[span], btc.change[span]));
  const value = (c: YourCoin) => ({ coin: c.symbol, price: c.price, day: c.change.day, week: c.change.week, month: c.change.month, btc: against(c), share: c.size, net: c.trades ? c.net : null, held: c.held || null })[sort.key];
  const head = (id: typeof sort.key, label: string) => <th aria-sort={ariaSort(sort, id)} className={cn(TH, id === "coin" ? "text-start" : "text-end")}><SortButton id={id} label={label} sort={sort} onSort={setSort} names={id === "coin"} /></th>;
  return (
    <Panel icon={Coins} title={say("Your coins in the market")} note={say("The coins you traded in the last {n} days or hold now.", { n: data.yourDays })}>
      {!data.yours.length ? <p className="text-sm text-muted-foreground">{say("Your coins show here once you have trades.")} <Link href="/import" className="text-primary hover:underline">{say("Import trades")}</Link></p> : (
        <div className="-mx-4 overflow-x-auto">
          <table ref={cards} className="cards w-full text-sm">
            <thead className="text-xs text-muted-foreground"><tr className="border-b border-border">
              {head("coin", say("Coin"))}{head("net", say("Your result"))}{held && head("held", say("You hold"))}{head("price", say("Price"))}{SPANS.map(s => head(s, spanName(s)))}{head("btc", say("Compared with Bitcoin"))}{head("share", say("Share of the market"))}
            </tr></thead>
            <tbody>
              {sorted(data.yours, value, sort.down).map(c => (
                <tr key={c.symbol} className="border-b border-border/60 last:border-0 hover:bg-muted/30" {...hover(() => (
                  <TipBox title={c.name} lines={[{ name: say("Place by size"), value: <Ltr>{c.rank}</Ltr> }, { name: say("Worth"), value: large(c.size) }, { name: say("Compared with Bitcoin, {span}", { span: spanName(span) }), value: <Move v={against(c)} /> }, { name: say("Your trades"), value: <Ltr>{c.trades}</Ltr> }, c.trades > 0 && { name: say("Net P&L"), value: <Amount v={c.net} />, strong: true }]} />
                ))}>
                  <td className={cn(TD, "whitespace-nowrap")}><span className="inline-flex items-center gap-2"><CoinLogo symbol={c.symbol} size={20} /><span><Link href={coinPage(c.symbol, addDays(localDay(), 1 - data.yourDays), localDay())} className="block font-medium leading-4 hover:text-primary hover:underline">{c.symbol}</Link><span className="block text-[11px] leading-4 text-muted-foreground">{c.name}</span></span></span></td>
                  <td className={cn(TD, "card-net whitespace-nowrap text-end")}>{c.trades ? <><Amount v={c.net} className="font-semibold" /><span className="block text-[11px] leading-4 text-muted-foreground">{say("[n|# trade|# trades]", { n: c.trades })}</span></> : "–"}</td>
                  {held && <td className={cn(TD, "whitespace-nowrap text-end")}>{c.held ? <Ltr>{amt(c.held)}</Ltr> : "–"}</td>}
                  <td className={cn(TD, "whitespace-nowrap text-end")}><Ltr>{dollars(c.price.toLocaleString("en-US", { maximumSignificantDigits: c.price >= 1000 ? 6 : 4 }))}</Ltr></td>
                  {SPANS.map(s => <td key={s} className={cn(TD, "text-end", s === span && "font-semibold")}><Move v={c.change[s]} /></td>)}
                  <td className={cn(TD, "text-end")}>{c.symbol === "BTC" ? "–" : <Move v={against(c)} />}</td>
                  <td className={cn(TD, "text-end")}><Ltr>{c.size / all.size < 0.0005 ? "<0.1%" : pct(c.size / all.size)}</Ltr></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="mt-2 text-[11px] text-muted-foreground">{say("Compared with Bitcoin: an arrow up did better than Bitcoin in the chosen time, an arrow down did less well.")}{data.unlisted > 0 && <> {say("[n|# of your coins is|# of your coins are] too small for this list.", { n: data.unlisted })}</>}</p>
    </Panel>
  );
}

// ── news, and where it all comes from ───────────────────────────────────────
function BigNews() {
  const { lang } = useI18n(), { data } = useNews(lang), big = data?.articles.filter(a => a.subject) ?? [];
  // The visitor's own language first, then the newest.
  const list = [...big.filter(a => a.lang === lang), ...big.filter(a => a.lang !== lang)].slice(0, 5).sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
  if (!list.length) return null;
  return (
    <Panel folds icon={Newspaper} title={say("News that can move the market")} aside={<Link href="/news?topic=big" className="text-xs font-medium text-primary hover:underline">{say("All of it")}</Link>}>
      <ul className="-mx-4 divide-y divide-border/60">
        {list.map(a => <li key={a.id}><Story a={a} day /></li>)}
      </ul>
      <div className="mt-2"><SeeAlso /></div>
    </Panel>
  );
}

function Sources({ data }: { data: MarketData }) {
  const said = data.sources.flatMap(s => (s.works && s.bitcoin ? [s.bitcoin] : [])), gap = said.length > 1 ? (Math.max(...said) - Math.min(...said)) / Math.min(...said) : null;
  const more: [string, ReactNode][] = [
    [say("Fear and greed"), <><Out href={MOOD_PAGE["Alternative.me"]!}>Alternative.me</Out>, <Out href={MOOD_PAGE.CoinyBubble!}>CoinyBubble</Out></>],
    [say("Prices of past days"), "Binance, Bybit, Bitstamp, Coinbase"],
    [say("Exchange rates of money"), <>Binance, <Out href="https://frankfurter.dev/">Frankfurter</Out>, <Out href="https://www.ecb.europa.eu/stats/policy_and_exchange_rates/euro_reference_exchange_rates/html/index.en.html">European Central Bank</Out></>],
    [say("Big economic dates"), <><Out href="https://www.bls.gov/schedule/">US Bureau of Labor Statistics</Out>, <Out href="https://www.federalreserve.gov/newsevents/calendar.htm">Federal Reserve</Out>, <Out href="https://www.bea.gov/news/schedule">US Bureau of Economic Analysis</Out></>],
  ];
  return (
    <Panel folds icon={RadioTower} title={say("Where the numbers come from")} note={say("Read again every {n} seconds. When a source stops answering, the next one takes over by itself.", { n: data.every })}>
      <div className="grid gap-x-8 gap-y-3 lg:grid-cols-2">
        <div>
          <h3 className="text-xs font-semibold text-muted-foreground">{say("Sizes and prices")}</h3>
          <ul className="mt-1.5 space-y-1.5 text-sm">
            {data.sources.map(s => (
              <li key={s.name} className="flex flex-wrap items-center gap-x-2">
                <span role="img" aria-label={s.works ? say("Answers") : say("Not responding")} className={cn("h-2 w-2 rounded-full", s.works ? "bg-emerald-500" : "bg-amber-500")} />
                <Out href={s.page}>{credit(s.name)}</Out>
                {s.shown && <span className="rounded-full bg-primary/10 px-1.5 py-0.5 text-[10px] font-semibold text-primary">{say("shown")}</span>}
                {s.bitcoin && <span className="ms-auto text-xs text-muted-foreground">{say("Bitcoin")} <Ltr className="font-semibold text-foreground">{dollars(Math.round(s.bitcoin).toLocaleString("en-US"))}</Ltr></span>}
              </li>
            ))}
          </ul>
          {gap != null && <p className="mt-1.5 text-[11px] text-muted-foreground">{say("Bitcoin's price differs by {n}% between them.", { n: (gap * 100).toFixed(2) })}</p>}
        </div>
        <dl className="space-y-1.5 text-xs">{more.map(([name, who]) => <div key={name}><dt className="font-semibold text-muted-foreground">{name}</dt><dd><bdi dir="ltr">{who}</bdi></dd></div>)}</dl>
      </div>
    </Panel>
  );
}

// ── the mood, and the big dates ─────────────────────────────────────────────
const MOOD_PAGE: Record<string, string> = { "Alternative.me": "https://alternative.me/crypto/fear-and-greed-index/", CoinyBubble: "https://coinybubble.com/" };
function MoodPanel({ data: { mood, moodBy, otherMood, rising } }: { data: MarketData }) {
  const last = mood[mood.length - 1], line = mood.slice(-90);
  if (!last) return null;
  const short = (d: string) => when(at(d), { month: "short", day: "numeric", timeZone: "UTC" });
  return (
    <Panel icon={HeartPulse} title={<Explain term="fearGreed">{say("Fear and greed")}</Explain>}>
      <p className="flex items-baseline gap-2"><Ltr className="text-3xl font-bold">{last.value}</Ltr><span className="text-sm font-semibold">{say(last.name)}</span></p>
      <div aria-hidden className="relative mt-2 h-2 rounded-full bg-gradient-to-r from-[var(--down-500)] via-muted to-[var(--up-500)] rtl:bg-gradient-to-l"><span className="absolute -top-1 h-4 w-1.5 -translate-x-1/2 rounded-full border-2 border-card bg-foreground rtl:translate-x-1/2" style={{ insetInlineStart: `${last.value}%` }} /></div>
      <p className="mt-1 flex justify-between text-[11px] text-muted-foreground"><span>{say("0 fear")}</span><span>{say("100 greed")}</span></p>
      <ul className="mt-2 grid grid-cols-3 gap-2 text-center">
        {([[1, say("Yesterday")], [7, say("A week ago")], [30, say("A month ago")]] as const).map(([n, label]) => { const m = moodBefore(mood, n); return m && <li key={n} className="rounded-lg bg-muted/60 px-1 py-1.5" title={say(m.name)}><span className="block text-[11px] text-muted-foreground">{label}</span><Ltr className="text-sm font-bold">{m.value}</Ltr></li>; })}
      </ul>
      <ul className="mt-3 space-y-1.5 border-t border-border pt-2 text-xs">
        {otherMood && <li className="flex justify-between gap-2"><span className="text-muted-foreground"><Fill text={say("{name}'s index, counted another way")} parts={{ name: <Out href={MOOD_PAGE.CoinyBubble!}>CoinyBubble</Out> }} /></span><span className="whitespace-nowrap font-semibold"><Ltr>{otherMood.value}</Ltr> · {say(otherMood.name)}</span></li>}
        {rising.of > 0 && <li className="flex justify-between gap-2"><span className="text-muted-foreground">{say("Big coins that rose in 24 hours")}</span><Ltr className="whitespace-nowrap font-semibold">{rising.up} / {rising.of}</Ltr></li>}
      </ul>
      <p className="mt-2 text-[11px] text-muted-foreground"><Fill text={say("Data from {name}")} parts={{ name: <Out href={MOOD_PAGE[moodBy]!}>{moodBy}</Out> }} /></p>
      {line.length > 7 && (
        <div dir="ltr" className="mt-3 h-28">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={line} margin={{ top: 4, right: 4, bottom: 0, left: 0 }}>
              <CartesianGrid vertical={false} stroke="hsl(var(--border))" />
              <ReferenceArea y1={0} y2={25} fill="var(--down-500)" fillOpacity={0.07} /><ReferenceArea y1={75} y2={100} fill="var(--up-500)" fillOpacity={0.07} />
              <XAxis dataKey="day" tickFormatter={short} tick={{ fontSize: 10, fill: "hsl(var(--muted-foreground))" }} tickLine={false} axisLine={false} minTickGap={36} />
              <YAxis domain={[0, 100]} ticks={[0, 25, 50, 75, 100]} width={26} tick={{ fontSize: 10, fill: "hsl(var(--muted-foreground))" }} tickLine={false} axisLine={false} />
              <Tooltip isAnimationActive={false} cursor={CURSOR} content={tipOf<Mood>(m => <TipBox title={when(at(m.day), { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" })} lines={[{ name: say(m.name), value: <Ltr>{m.value}</Ltr> }]} />)} />
              <Line dataKey="value" stroke="var(--series-1)" strokeWidth={2} dot={false} activeDot={{ r: 3 }} isAnimationActive={false} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      )}
    </Panel>
  );
}

const ABOUT: Record<string, () => string> = {
  "US Non-Farm Payrolls": () => say("How many jobs the US added last month."),
  "US CPI Release": () => say("How fast prices in US shops are rising."),
  "US PPI Release": () => say("How fast costs for US companies are rising."),
  "FOMC Rate Decision": () => say("The US central bank decides on its interest rate."),
  "FOMC Minutes": () => say("What was said at the US central bank's last meeting."),
  "US PCE Inflation": () => say("The measure of rising prices the US central bank watches most."),
  "US GDP": () => say("How fast the US economy is growing."),
};
function BigDates({ dates }: { dates: MarketData["dates"] }) {
  const today = localDay();
  return dates.length > 0 && (
    <Panel folds icon={CalendarDays} title={say("Big economic dates")} note={say("Prices can move fast around these.")}>
      <ul className="space-y-1.5">
        {dates.slice(0, 6).map(e => {
          const left = Math.round((Date.parse(e.date) - Date.parse(today)) / 86_400_000);
          return (
            <li key={e.date + e.event} className="flex items-start gap-3 rounded-lg bg-muted/40 px-3 py-2">
              <span className="w-14 shrink-0"><span className="block text-sm font-bold leading-4">{when(at(e.date), { month: "short", day: "numeric", timeZone: "UTC" })}</span><span className="text-[11px] text-muted-foreground">{left <= 0 ? say("Today") : say("{d} d", { d: left })}</span></span>
              <span className="min-w-0"><span className="block text-sm font-medium leading-4">{say(e.event)}</span><span className="block text-[11px] leading-4 text-muted-foreground">{ABOUT[e.event]?.()}</span></span>
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}
