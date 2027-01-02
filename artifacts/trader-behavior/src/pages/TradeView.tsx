import { CoinLogo, coinOf } from "@/components/CoinLogo";
import { coinPage } from "@/lib/coins";
import { Liquidated } from "@/components/MoneyMoves";
import { LeftCoins, type LeftTo } from "@/components/LeftCoins";
import { exchangeName, noLeverage } from "@/lib/coverage";
import { inExample } from "@/lib/example";
import { sizeText } from "@/lib/forex";
import { say, sayIt, spanText, when, type Said, percent } from "@/lib/say";
import { Amount, moneyTone, Tint } from "@/components/Amount";
import { Fees } from "@/components/FeeParts";
import type { FeeParts } from "@/lib/source";
import { hover } from "@/components/FollowTip";
import { Sourced } from "@/components/Sourced";
import { TipBox, TradesTip } from "@/components/Tips";
import { Info, Label as Explain } from "@/components/Info";
import type { Term } from "@/lib/glossary";
import { useEffect, useState, type ReactNode } from "react";
import { fold } from "@/lib/cards";
import { Link, useParams } from "wouter";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, BrainCircuit, CalendarDays, ChevronLeft, ChevronRight, CircleAlert, CircleCheck, Coins, History, NotebookPen, Plus, Sparkles, Tag, X } from "lucide-react";
import { getJson } from "@/lib/get-json";
import { amt, lostAmt, signedAmt, tinted, withMinus, LEAST } from "@/lib/currency";
import { useReviewText } from "@/lib/review-text";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import TradeWords from "@/components/TradeWords";
import TradeChart from "@/components/TradeChart";
import TradeCost, { feeText } from "@/components/TradeCost";
import { costOf } from "@/lib/trade-parts";
import type { ChartData } from "@/lib/trade-chart";

/**
 * One trade on its own page: every detail, the habits it showed, the day around it and the
 * trader's own notes. GET /api/trade-story/:id (api-python/traderboard/trade_story.py).
 * The price chart is allowed on single-trade pages only (product rule).
 */
interface Story {
  trade: {
    id: number; timestamp: string; closedAt: string | null; exchange: string; instrumentType: string; symbol: string;
    direction: string; positionSize: number; lots?: number | null; entryPrice: number; exitPrice: number | null; fees: number; feeParts?: FeeParts | null;
    fundingRate: number | null; realizedPnl: number | null; funding: number; liquidated: boolean; leverage: number; marginUsed: number | null;
    remarks: string | null; mood: string | null; planFollowed: boolean | null; net: number | null; isOpen: boolean; usdNet?: number;
    leftTo?: LeftTo;
  };
  /** Ask what became of coins that were bought and never sold here. */
  askLeft?: boolean;
  day: string; habits: string[]; tags: string[]; dayNet: number; prevId: number | null; nextId: number | null;
  why: Record<string, Said>;
  normal: {
    size: { trade: number; usual: number; times: number } | null;
    hold: { trade: number; winners: number | null; losers: number | null } | null;
    hour: { hour: number; net: number; trades: number; best: number | null; worst: number | null };
    day: { trades: number; usual: number };
  };
  dayTrades: { id: number; time: string; symbol: string; direction: string; net: number | null; open: boolean }[];
  coin: {
    trades: number; closed: number; wins: number; net: number; avgHoldMin: number | null; rank: number | null;
    recent: { id: number; time: string; direction: string; net: number | null; open: boolean }[];
  };
  lossesBefore: number;
}

const tone = (n: number | null) => (n == null || Math.abs(n) < LEAST ? "" : n > 0 ? "text-emerald-600 dark:text-emerald-400" : "text-red-600 dark:text-red-400");
/** For sentences: <Tint> colours a loss. */
const signed = (n: number | null) => (n == null ? "–" : signedAmt(n));
/** For amounts that stand alone in colour. */
const inColour = (n: number | null) => (n == null ? "–" : tinted(n));
const time = (iso: string) => when(iso, { dateStyle: "medium", timeStyle: "short" });
function held(a: string, b: string | null) {
  return b ? spanText((Date.parse(b) - Date.parse(a)) / 60000) : say("Still open");
}
const Field = ({ label, term, tip, children }: { label: string; term?: Term; tip: () => ReactNode; children: ReactNode }) => (
  <div className="tipped min-w-0" {...hover(tip)}>
    <dt className="text-[11px] uppercase tracking-wide text-muted-foreground max-md:[&_.truncate]:whitespace-normal">{term ? <Explain term={term}>{label}</Explain> : label}</dt>
    <dd className="font-medium tabular-nums max-md:[overflow-wrap:anywhere] md:truncate"><bdi>{children}</bdi></dd>
  </div>
);

export default function TradeView() {
  const { id } = useParams<{ id: string }>();
  const rv = useReviewText();
  const { data, isLoading, isError } = useQuery<Story>({ queryKey: ["trade-story", id], queryFn: () => getJson(`/api/trade-story/${id}`) });
  const [note, setNote] = useState("");
  useEffect(() => { setNote(data?.trade.remarks ?? ""); }, [data?.trade.remarks]);
  // Prices in the coin's quote; asked in dollars so entry and candles match.
  const chart = useQuery<ChartData>({
    queryKey: ["trade-chart", id],
    queryFn: async () => { const r = await fetch(`/api/trade-story/${id}/chart`, { headers: { "x-dollars": "1" } }); if (!r.ok) throw new Error(String(r.status)); return r.json(); },
    staleTime: 5 * 60_000, refetchInterval: q => (q.state.data && q.state.data.closeAt == null ? 60_000 : false),
  });
  const qc = useQueryClient();
  const [tags, setTags] = useState<string[]>([]);
  const [newTag, setNewTag] = useState("");
  useEffect(() => { setTags(data?.tags ?? []); }, [data?.tags]);
  const tagMut = useMutation({
    mutationFn: async ({ tag, remove }: { tag: string; remove?: boolean }) => {
      const r = remove
        ? await fetch(`/api/tba/trades/${id}/tags/${encodeURIComponent(tag)}`, { method: "DELETE" })
        : await fetch(`/api/tba/trades/${id}/tags`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ tag }) });
      if (!r.ok) throw new Error(String(r.status));
      return (await r.json()).tags as string[];
    },
    onSuccess: list => { setTags(list); setNewTag(""); qc.invalidateQueries({ queryKey: ["trade-story", id] }); },
  });
  const addTag = () => { const v = newTag.trim().slice(0, 40); if (v && !tags.includes(v)) tagMut.mutate({ tag: v }); };
  const save = useMutation({
    mutationFn: async () => {
      const r = await fetch(`/api/trade-story/${id}/note`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ note }) });
      if (!r.ok) throw new Error(String(r.status));
    },
  });

  if (isLoading) return <div className="space-y-4"><Skeleton className="h-10 w-64" /><Skeleton className="h-48 rounded-xl" /></div>;
  if (isError || !data) return <p className="text-sm text-muted-foreground">{say("This trade could not be loaded.")} <Link href="/trades" className="text-primary hover:underline">{say("Back to trades")}</Link></p>;

  const t = data.trade;
  const n = data.normal;
  const long = /long|buy/i.test(t.direction);
  // Funding is part of the result; here it has a field of its own.
  const funding = t.funding ?? 0, gross = t.realizedPnl == null ? null : t.realizedPnl - funding;
  // Dollar amounts from the chart, shown in the display currency at this trade's own rate.
  const rate = chart.data?.entry ? t.entryPrice / chart.data.entry : t.usdNet && t.net != null && Math.abs(t.usdNet) > 1e-9 ? t.net / t.usdNet : 1;
  const known = !!chart.data?.byFill && chart.data.fills.length > 0;
  const cost = chart.isLoading ? null : costOf({
    long, size: Math.abs(t.positionSize), entry: t.entryPrice / rate, exit: t.exitPrice == null ? null : t.exitPrice / rate, openAt: Date.parse(t.timestamp), closeAt: t.closedAt ? Date.parse(t.closedAt) : null,
    fees: t.fees / rate, liquidated: t.liquidated, inverse: /USD_/.test(t.symbol), market: t.instrumentType, symbol: t.symbol,
  }, known ? chart.data!.fills : []);
  /** "Amount $ 36K · Fee $ 7.10" under a step of the timeline. */
  const costText = (amount: number, fee: number | null) => `${say("Amount")} ${amt(amount * rate)}${fee == null ? "" : ` · ${say(fee < 0 ? "Maker rebate" : "Fee")} ${feeText(Math.abs(fee) * rate)}`}`;
  const ex = chart.data?.extremes;
  const kept = ex && ex.bestPnl > 0 && t.net != null ? Math.round(((t.usdNet ?? t.net) / ex.bestPnl) * 100) : null;
  const move = t.exitPrice != null && t.entryPrice ? ((t.exitPrice - t.entryPrice) / t.entryPrice) * 100 * (long ? 1 : -1) : null;
  const c = data.coin;
  // Plain sentences on what happened, built only from this trade's own numbers.
  const story: { text: string; tone?: "good" | "bad" }[] = [];
  story.push({
    text: t.isOpen ? say(long ? "Long {symbol}, still open." : "Short {symbol}, still open.", { symbol: t.symbol })
      : [
        say(t.net! >= 0 ? (long ? "Long {symbol}, held {time}, made {money}." : "Short {symbol}, held {time}, made {money}.") : (long ? "Long {symbol}, held {time}, lost {money}." : "Short {symbol}, held {time}, lost {money}."),
          { symbol: t.symbol, time: held(t.timestamp, t.closedAt), money: t.net! >= 0 ? signed(t.net) : lostAmt(t.net!) }),
        move != null && say(move >= 0 ? "The price moved {pct}% in your favor." : "The price moved {pct}% against you.", { pct: Math.abs(move).toFixed(2) }),
      ].filter(Boolean).join(" "),
    tone: t.isOpen ? undefined : t.net! >= 0 ? "good" : "bad",
  });
  if (Math.abs(funding) > 0 && !t.isOpen && Math.abs(funding) >= Math.abs(t.net ?? 0) * 0.1) story.push({ text: funding < 0 ? say("Holding it cost {money} in funding.", { money: amt(-funding) }) : say("Holding it earned {money} in funding.", { money: amt(funding) }), tone: funding < 0 ? "bad" : "good" });
  if (ex && !t.isOpen) {
    if (ex.bestPnl > 0 && t.net! < 0) story.push({ text: say("It was {money} in profit at its best, then closed at a loss.", { money: signed(ex.bestPnl * rate) }), tone: "bad" });
    else if (kept != null && kept >= 0) story.push({ text: say("You kept {pct}% of its best point, {money}.", { pct: kept, money: signed(ex.bestPnl * rate) }), tone: kept >= 60 ? "good" : undefined });
    if (ex.worstPnl < 0) story.push({ text: say("Its low point was {money}.", { money: signed(ex.worstPnl * rate) }) });
  }
  if (data.lossesBefore >= 2) story.push({ text: say("Losing trades in a row just before it: {n}.", { n: data.lossesBefore }), tone: "bad" });
  if (n.size && n.size.times >= 1.5) story.push({ text: say("Size was {x}× your usual.", { x: n.size.times.toFixed(1) }), tone: "bad" });
  // A liquidation is shown by its sign beside the name.
  const own = data.habits.filter(h => h !== "liquidated");
  if (own.length) story.push({ text: say("Habits to work on: {list}.", { list: own.map(h => rv(h as never)).join(say(", ")) }), tone: "bad" });
  else if (!t.isOpen && !data.habits.length) story.push({ text: say("A clean trade: none of the costly habits showed."), tone: "good" });
  if (c.rank != null && c.closed > 1) story.push({ text: say(c.rank === 1 ? "Your best result of {n} closed {symbol} trades." : "By result, number {rank} of {n} closed {symbol} trades.", { rank: c.rank, n: c.closed, symbol: t.symbol }), tone: c.rank === 1 ? "good" : undefined });
  // What the hover boxes say about each group of details.
  const priceText = (v: number) => v.toLocaleString("en-US", { maximumSignificantDigits: 7 });
  const num = (v: number) => <bdi dir="ltr">{v.toLocaleString("en-US", { maximumSignificantDigits: 8 })}</bdi>;
  const netTip = () => t.isOpen ? <TipBox title={say("Still open")} lines={[{ name: say("Fees so far"), value: <Amount v={-t.fees} /> }]} /> : (
    <TipBox title={say("Net P&L")} lines={[
      gross != null && { name: say("Gross P&L"), value: <Amount v={gross} /> }, { name: say("Fees"), value: <Amount v={-t.fees} /> }, !!funding && { name: say("Funding fee"), value: <Amount v={funding} /> },
      !!gross && { name: say("Fees out of the result"), value: <bdi dir="ltr">{percent(Math.round((Math.abs(t.fees) / Math.abs(gross)) * 100))}</bdi> }, t.net != null && { name: say("Net P&L"), value: <Amount v={t.net} />, strong: true }]} />
  );
  const priceTip = () => (
    <TipBox title={say("Price")} lines={[
      { name: say("Entry price"), value: num(t.entryPrice) }, t.exitPrice != null && { name: say("Exit price"), value: num(t.exitPrice) },
      move != null && { name: move >= 0 ? say("In your favor") : say("Against you"), value: <span className={moneyTone(move)}><bdi dir="ltr">{percent(Math.abs(move).toFixed(2))}</bdi></span>, strong: true }]} />
  );
  const timeTip = () => (
    <TipBox title={say("Time held")} lines={[
      { name: say("Opened"), value: time(t.timestamp) }, t.closedAt != null && { name: say("Closed"), value: time(t.closedAt) },
      n.hold?.winners != null && { name: say("Your winners, usually"), value: hours(n.hold.winners) }, n.hold?.losers != null && { name: say("Your losers, usually"), value: hours(n.hold.losers) },
      { name: say("This trade"), value: held(t.timestamp, t.closedAt), strong: true }]} />
  );
  const unknown = noLeverage(t);
  const sizeTip = () => (
    <TipBox title={say("Size")} lines={[
      { name: say("Amount"), value: t.lots ? sizeText(t.positionSize, t.lots) : num(t.positionSize) }, t.leverage > 1 && { name: say("Leverage"), value: <bdi dir="ltr">{t.leverage}×</bdi> }, !!unknown && { name: say("Leverage"), value: "–" }, t.marginUsed != null && { name: say("Margin used"), value: amt(t.marginUsed) },
      n.size != null && { name: say("Your usual size"), value: amt(n.size.usual) }, n.size != null && { name: say("This trade"), value: amt(n.size.trade), strong: true }]} hint={unknown} />
  );
  const pointTip = () => ex && (
    <TipBox title={say("Price during the trade")} lines={[
      { name: say("Best point"), value: <Amount v={ex.bestPnl * rate} /> }, { name: say("Reached"), value: time(new Date(ex.bestAt).toISOString()) },
      { name: say("Low point"), value: <Amount v={ex.worstPnl * rate} /> }, { name: say("Reached"), value: time(new Date(ex.worstAt).toISOString()) },
      ex.inProfit != null && { name: say("Time in profit"), value: <bdi dir="ltr">{percent(Math.round(ex.inProfit * 100))}</bdi> },
      t.net != null && ex.bestPnl > 0 && { name: say("Given back since the best point"), value: <Amount v={Math.min(0, t.net - ex.bestPnl * rate)} /> }, t.net != null && { name: say("Result when closed"), value: <Amount v={t.net} />, strong: true }]} />
  );
  const coinTip = () => (
    <TipBox title={<bdi>{t.symbol}</bdi>} sub={say("All your trades in it")} lines={[
      { name: say("Finished trades"), value: c.closed }, { name: say("That made money"), value: c.wins }, { name: say("That lost money"), value: c.closed - c.wins },
      c.closed > 0 && { name: say("Average trade"), value: <Amount v={c.net / c.closed} /> }, c.rank != null && { name: say("Place of this trade"), value: say("{a} of {b}", { a: c.rank, b: c.closed }) }, { name: say("Net P&L"), value: <Amount v={c.net} />, strong: true }]} />
  );
  // When things happened, in order.
  const steps: { at: number; label: string; value: string; cls?: string; cost?: string }[] = [
    { at: Date.parse(t.timestamp), label: say("Opened"), value: say("at {price}", { price: priceText(t.entryPrice) }), cost: cost?.opening ? costText(cost.opening.amount, cost.opening.fee) : undefined },
  ];
  if (ex) {
    steps.push({ at: ex.bestAt, label: say("Best point"), value: inColour(ex.bestPnl * rate), cls: tone(ex.bestPnl) });
    steps.push({ at: ex.worstAt, label: say("Low point"), value: inColour(ex.worstPnl * rate), cls: tone(ex.worstPnl) });
  }
  if (t.closedAt) steps.push({ at: Date.parse(t.closedAt), label: say("Closed"), value: `${say("at {price}", { price: t.exitPrice == null ? "–" : priceText(t.exitPrice) })} · ${inColour(t.net)}`, cls: tone(t.net), cost: cost?.closing ? costText(cost.closing.amount, cost.closing.fee == null ? null : cost.closing.fee + cost.liquidation) : undefined });
  steps.sort((a, b) => a.at - b.at);

  return (
    <div className="space-y-5 pb-16 max-w-6xl">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link href="/trades" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="h-4 w-4 rtl:rotate-180" />{say("Trades")}
        </Link>
        <div className="ms-auto flex items-center gap-1">
          <StepLink id={data.prevId}><ChevronLeft className="h-4 w-4 rtl:rotate-180" />{say("Previous trade")}</StepLink>
          <StepLink id={data.nextId}>{say("Next trade")}<ChevronRight className="h-4 w-4 rtl:rotate-180" /></StepLink>
        </div>
      </div>

      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold tracking-tight flex items-center gap-2">
            <Link href={`${coinPage(coinOf(t.symbol))}?range=all`} title={say("Open this coin's page")} className="inline-flex items-center gap-2 hover:text-primary"><CoinLogo symbol={t.symbol} size={34} className="" /><bdi dir="ltr">{t.symbol}</bdi></Link>
            <span className={cn("font-sans text-xs font-semibold uppercase rounded-full px-2.5 py-0.5", long ? "bg-emerald-500/15 text-emerald-800 dark:text-emerald-400" : "bg-red-500/15 text-red-700 dark:text-red-400")}>
              {long ? say("Long") : say("Short")}
            </span>
          </h1>
          <p className="text-sm text-muted-foreground mt-1 ">{exchangeName(t.exchange)} · {say(t.instrumentType)} · <bdi>{time(t.timestamp)}</bdi></p>
        </div>
        <div className="text-end max-sm:text-start">
          <p className="text-[11px] uppercase tracking-wide text-muted-foreground"><Explain term="netPnl">{say("Net P&L")}</Explain></p>
          <p {...hover(netTip)} className={cn("tipped text-3xl font-bold tabular-nums", tone(t.net))}><bdi dir="ltr">{t.isOpen ? say("Open") : inColour(t.net)}</bdi></p>
        </div>
      </div>

      {!inExample && (data.askLeft || t.leftTo) && <LeftCoins key={`${t.id}${t.leftTo}`} id={t.id} openedAt={t.timestamp} closedAt={t.closedAt} left={t.leftTo ?? null} />}

      <section className="rounded-xl border border-border bg-card p-4 space-y-2">
        <h2 className="text-sm font-semibold flex items-center gap-1.5"><Sparkles className="h-4 w-4 text-primary" />{say("What happened")}</h2>
        <ul className="space-y-1" {...hover(netTip)}>
          {story.map((x, i) => (
            <li key={i} className="flex gap-2 text-sm">
              <span className={cn("mt-1.5 h-2 w-2 rounded-full shrink-0", x.tone === "good" ? "bg-emerald-500" : x.tone === "bad" ? "bg-red-500" : "bg-muted-foreground/40")} />
              <span><Tint text={x.text} /></span>
            </li>
          ))}
        </ul>
      </section>

      <section className="rounded-xl border border-border bg-card p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold">{say("Price during the trade")}</h2>
          {chart.data?.pair && <span className="text-xs text-muted-foreground"><bdi dir="ltr">{chart.data.pair}</bdi> · {say("public prices from {name}", { name: chart.data.place ?? "Binance" })}</span>}
        </div>
        {chart.isLoading ? <Skeleton className="h-64 rounded-lg" />
          : chart.data && chart.data.candles.length > 1 && !chart.data.matches ? <p className="text-sm text-muted-foreground py-8 text-center">{say("This trade's prices don't match the market's prices at that time, so no chart is shown. This happens with demo or hand-typed trades.")}</p>
          : chart.data && chart.data.candles.length > 1 ? <TradeChart key={id} d={chart.data} id={id} rate={rate} />
          : <p className="text-sm text-muted-foreground py-8 text-center">{inExample ? (t.lots ? say("On your own trades, the price chart appears here when prices for the pair are available.") : say("On your own trades, the price chart appears here.")) : say("No price history is available for this coin.")}</p>}
        {ex && (
          <div className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-4" {...hover(pointTip)}>
            <div className="rounded-lg bg-emerald-500/10 px-3 py-2">
              <p className="text-[11px] uppercase tracking-wide text-muted-foreground"><Explain term="bestPoint">{say("Best point")}</Explain></p>
              <p className={cn("font-bold tabular-nums", tone(ex.bestPnl))}><bdi dir="ltr">{inColour(ex.bestPnl * rate)}</bdi></p>
            </div>
            <div className="rounded-lg bg-red-500/10 px-3 py-2">
              <p className="text-[11px] uppercase tracking-wide text-muted-foreground"><Explain term="worstPoint">{say("Low point")}</Explain></p>
              <p className={cn("font-bold tabular-nums", tone(ex.worstPnl))}><bdi dir="ltr">{inColour(ex.worstPnl * rate)}</bdi></p>
            </div>
            <div className="rounded-lg bg-muted px-3 py-2">
              <p className="text-[11px] uppercase tracking-wide text-muted-foreground"><Explain term="keptOfBest">{say("Kept of the best")}</Explain></p>
              <p className="font-bold tabular-nums">{kept == null ? "–" : kept < 0 ? say("None this time") : percent(kept)}</p>
            </div>
            <div className="rounded-lg bg-muted px-3 py-2">
              <p className="text-[11px] uppercase tracking-wide text-muted-foreground">{say("Time in profit")}</p>
              <p className="font-bold tabular-nums">{ex.inProfit == null ? "–" : percent(Math.round(ex.inProfit * 100))}</p>
            </div>
          </div>
        )}
      </section>

      <section className="rounded-xl border border-border bg-card p-4">
        <dl className="grid grid-cols-2 sm:grid-cols-4 gap-x-4 gap-y-3 text-sm">
          <Field tip={priceTip} label={say("Entry price")}>{num(t.entryPrice)}</Field>
          <Field tip={priceTip} label={say("Exit price")}>{t.exitPrice != null ? num(t.exitPrice) : "–"}</Field>
          <Field tip={priceTip} label={say("Price move")}>{move == null ? "–" : <span className={moneyTone(move)}>{withMinus(move, percent(Math.abs(move).toFixed(2)))}</span>}</Field>
          <Field tip={timeTip} label={say("Holding time")}>{held(t.timestamp, t.closedAt)}</Field>
          <Field tip={sizeTip} label={say("Size")}>{t.lots ? <bdi dir="ltr">{sizeText(t.positionSize, t.lots)}</bdi> : num(t.positionSize)}</Field>
          <Field tip={sizeTip} label={say("Leverage")} term="leverage">{unknown ? "–" : `${t.leverage}×`}</Field>
          <Field tip={sizeTip} label={say("Margin used")} term="margin">{t.marginUsed != null ? amt(t.marginUsed) : "–"}</Field>
          <Field tip={timeTip} label={say("Closed")}>{t.closedAt ? time(t.closedAt) : "–"}</Field>
          <Field tip={netTip} label={say("Gross P&L")} term="grossPnl"><span className={tone(gross)}>{inColour(gross)}</span></Field>
          <Field tip={netTip} label={say("Fees")} term="fees"><Fees fees={t.fees} parts={t.feeParts} funding={funding} className="max-md:-mb-5 max-md:flex-wrap max-md:content-start"><span className={tone(-t.fees)}>{inColour(-t.fees)}</span></Fees>{t.liquidated && <Liquidated className="ms-1.5" />}</Field>
          <Field tip={netTip} label={say("Funding fee")} term="funding">{funding ? <span className={tone(funding)}>{inColour(funding)}</span> : t.fundingRate != null ? percent((t.fundingRate * 100).toFixed(4)) : "–"}</Field>
          <Field tip={netTip} label={say("Fees share")} term="feesShare">{gross ? say("{pct}% of gross", { pct: Math.round((Math.abs(t.fees) / Math.abs(gross)) * 100) }) : "–"}</Field>
        </dl>
      </section>

      <section ref={fold} className="fold rounded-xl border border-border bg-card p-4 space-y-2">
        <h2 className="text-sm font-semibold">{say("Compared with your normal")} <span className="font-normal text-muted-foreground text-xs">{say("(last 90 days)")}</span> <Info term="yourNormal" /></h2>
        <ul className="grid sm:grid-cols-2 gap-x-6 gap-y-1.5 text-sm">
          {n.size && <Compare tip={sizeTip} bad={n.size.times >= 2} text={say("Size {x}× your usual ({a} vs {b})", { x: n.size.times.toFixed(1), a: amt(n.size.trade), b: amt(n.size.usual) })} />}
          {n.hold && <Compare tip={timeTip} bad={t.net != null && t.net < 0 && n.hold.winners != null && n.hold.trade > n.hold.winners * 1.5}
            text={say("Held {a}; winners {b}, losers {c}", { a: hours(n.hold.trade), b: n.hold.winners == null ? "–" : hours(n.hold.winners), c: n.hold.losers == null ? "–" : hours(n.hold.losers) })} />}
          <Compare tip={() => (
            <TipBox title={say("Trades opened at {hour}", { hour: hh(n.hour.hour) })} lines={[{ name: say("Trades"), value: n.hour.trades }, n.hour.trades > 0 && { name: say("Average trade"), value: <Amount v={n.hour.net / n.hour.trades} /> }, { name: say("Net P&L"), value: <Amount v={n.hour.net} />, strong: true }]} />
          )} bad={n.hour.worst === n.hour.hour} good={n.hour.best === n.hour.hour}
            text={[
              say("Opened at {hour}. Your trades at this hour: {n}, result {money}", { hour: hh(n.hour.hour), n: n.hour.trades, money: signed(n.hour.net) }),
              n.hour.best != null && say("best hour {hour}", { hour: hh(n.hour.best) }), n.hour.worst != null && say("toughest hour {hour}", { hour: hh(n.hour.worst) }),
            ].filter(Boolean).join(" · ")} />
          <Compare tip={() => <TradesTip title={say("That day")} sub={when(data.day + "T12:00:00", { dateStyle: "long" })} from={data.day} to={data.day} />} bad={n.day.usual > 0 && n.day.trades >= n.day.usual * 2} text={say("Trades that day: {n}. Your usual: {usual}", { n: n.day.trades, usual: n.day.usual })} />
        </ul>
      </section>

      <div className="grid gap-4 md:grid-cols-2">
        <section ref={fold} className="fold rounded-xl border border-border bg-card p-4 space-y-2">
          <h2 className="text-sm font-semibold flex items-center gap-1.5"><History className="h-4 w-4 text-primary" />{say("Timeline")}</h2>
          <ol className="relative border-s border-border ms-1.5 space-y-3">
            {steps.map((st, i) => (
              <li key={i} className="ps-4 relative" {...hover(() => <TipBox title={st.label} lines={[{ name: say("Time"), value: when(st.at, { dateStyle: "medium", timeStyle: "short" }) }, st.at > Date.parse(t.timestamp) && { name: say("After opening"), value: spanText((st.at - Date.parse(t.timestamp)) / 60_000) }]} />)}>
                <span className="absolute -start-[5px] top-1.5 h-2.5 w-2.5 rounded-full bg-primary" />
                <div className="flex flex-wrap items-baseline justify-between gap-x-3 text-sm">
                  <span className="font-medium">{st.label}</span>
                  <bdi className={cn("tabular-nums font-semibold", st.cls)}>{st.value}</bdi>
                </div>
                <div className="flex flex-wrap justify-between gap-x-3 text-xs text-muted-foreground"><span>{when(st.at, { dateStyle: "medium", timeStyle: "short" })}</span>{st.cost && <span className="tabular-nums">{st.cost}</span>}</div>
              </li>
            ))}
          </ol>
          {!ex && <p className="text-xs text-muted-foreground">{say("The best and the low point show when the coin's price history is available.")}</p>}
        </section>

        <section ref={fold} className="fold rounded-xl border border-border bg-card p-4 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold flex items-center gap-1.5"><Coins className="h-4 w-4 text-primary" />{say("Your record on")} <bdi dir="ltr">{t.symbol}</bdi></h2>
            <Link href={`${coinPage(coinOf(t.symbol))}?range=all`} className="text-xs text-primary hover:underline">{say("Open this coin's page")}</Link>
          </div>
          <div className="grid grid-cols-3 gap-2 text-sm" {...hover(coinTip)}>
            <div className="rounded-lg bg-muted/60 px-2.5 py-1.5"><p className="text-[10px] text-muted-foreground">{say("Net P&L")}</p><p className={cn("font-bold tabular-nums", tone(c.net))}><bdi dir="ltr">{inColour(c.net)}</bdi></p></div>
            <div className="rounded-lg bg-muted/60 px-2.5 py-1.5"><p className="text-[10px] text-muted-foreground"><Explain term="winRate">{say("Win rate")}</Explain></p><p className="font-bold tabular-nums">{c.closed ? percent(Math.round((c.wins / c.closed) * 100)) : "–"}</p></div>
            <div className="rounded-lg bg-muted/60 px-2.5 py-1.5"><p className="text-[10px] text-muted-foreground">{say("Avg hold")}</p><p className="font-bold tabular-nums">{c.avgHoldMin == null ? "–" : hours(c.avgHoldMin)}</p></div>
          </div>
          {c.recent.length > 0 && (
            <ul className="divide-y divide-border text-sm">
              {c.recent.map(r => (
                <li key={r.id}>
                  <Link href={`/trade/${r.id}`} className="grid grid-cols-[6.5rem_minmax(0,1fr)_auto] items-center gap-2 py-1.5 px-1 rounded hover:bg-muted/50">
                    <span className="text-xs text-muted-foreground tabular-nums">{when(r.time, { dateStyle: "medium" })}</span>
                    <span className="text-xs text-muted-foreground">{/long|buy/i.test(r.direction) ? say("Long") : say("Short")}</span>
                    <bdi dir="ltr" className={cn("tabular-nums", tone(r.net))}>{r.open ? say("Open") : inColour(r.net)}</bdi>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <section className="rounded-xl border border-border bg-card p-4 space-y-2">
          <h2 className="text-sm font-semibold flex items-center gap-1.5"><BrainCircuit className="h-4 w-4 text-primary" />{say("Behavior on this trade")}</h2>
          {data.habits.length === 0 ? (
            <p className="text-sm text-muted-foreground">{say("A clean trade: none of the costly habits showed.")}</p>
          ) : data.habits.every(h => h === "liquidated") ? (
            <p className="text-sm text-muted-foreground">{say("No habits to work on here.")}</p>
          ) : (
            <ul className="space-y-1.5">
              {data.habits.filter(h => h !== "liquidated").map(h => (
                <li key={h} className="text-sm">
                  <div className="flex items-center gap-2 font-medium"><span className="h-2 w-2 rounded-full bg-amber-500 shrink-0" />{rv(h as never)}</div>
                  {data.why[h] && <p className="text-xs text-muted-foreground ps-4"><Tint text={sayIt(data.why[h], lostAmt)} /></p>}
                </li>
              ))}
            </ul>
          )}
          <Link href="/behavior?look=habits" className="text-xs text-primary hover:underline">{say("How each habit is found")}</Link>
        </section>

        <section ref={fold} className="fold rounded-xl border border-border bg-card p-4 space-y-2">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold flex items-center gap-1.5"><CalendarDays className="h-4 w-4 text-primary" />{say("That day")}</h2>
            <Link href={`/day/${data.day}`} className="text-xs text-primary hover:underline">{say("Open day")}</Link>
          </div>
          <p className="text-xs text-muted-foreground">{say("Trades: {n}", { n: data.dayTrades.length })} · {say("day result")} <Sourced m="net" name={say("Net P&L")} from={data.day} to={data.day}><bdi dir="ltr" className={cn("font-semibold", tone(data.dayNet))}>{inColour(data.dayNet)}</bdi></Sourced></p>
          <ul className="divide-y divide-border text-sm max-h-56 overflow-y-auto">
            {data.dayTrades.map(d => (
              <li key={d.id}>
                <Link href={`/trade/${d.id}`} className={cn("flex items-center justify-between gap-2 py-1.5 hover:bg-muted/50 px-1 rounded", d.id === t.id && "bg-primary/10 font-semibold")}>
                  <span className="tabular-nums text-muted-foreground text-xs w-16 whitespace-nowrap">{when(d.time, { hour: "2-digit", minute: "2-digit" })}</span>
                  <CoinLogo symbol={d.symbol} size={18} className="" /><bdi dir="ltr" className="flex-1 truncate">{d.symbol}</bdi>
                  <bdi dir="ltr" className={cn("tabular-nums", tone(d.net))}>{d.open ? say("Open") : inColour(d.net)}</bdi>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      </div>

      {cost && <TradeCost cost={cost} rate={rate} fees={t.fees} known={known} lots={t.lots} />}

      <section className="rounded-xl border border-border bg-card p-4 space-y-2">
        <h2 className="text-sm font-semibold flex items-center gap-1.5"><NotebookPen className="h-4 w-4 text-primary" />{say("Your journal")}</h2>
        <div className="flex flex-wrap items-center gap-1.5">
          <Tag className="h-3.5 w-3.5 text-muted-foreground" />
          {tags.map(x => (
            <span key={x} className="inline-flex items-center gap-1 text-xs rounded-full bg-muted ps-2 pe-1 py-0.5">
              {say(x)}
              <button type="button" aria-label={say("Remove {tag}", { tag: x })} onClick={() => tagMut.mutate({ tag: x, remove: true })} className="tap rounded-full hover:bg-background p-0.5"><X className="h-3 w-3" /></button>
            </span>
          ))}
          <form onSubmit={e => { e.preventDefault(); addTag(); }} className="inline-flex items-center gap-1">
            <input value={newTag} onChange={e => setNewTag(e.target.value)} maxLength={40} aria-label={say("Add tag")} placeholder={say("Add a tag (setup, lesson…)")}
              className="h-7 max-md:h-10 max-md:w-60 w-64 rounded-md border border-border bg-background px-2 text-xs" />
            <Button type="submit" size="sm" variant="outline" aria-label={say("Add tag")} className="h-7 px-2" disabled={!newTag.trim() || tagMut.isPending}><Plus className="h-3.5 w-3.5" /></Button>
          </form>
          {tagMut.isError && <span className="text-xs text-red-600">{say("Could not change tags.")}</span>}
        </div>
        <div className="flex flex-wrap gap-4 pt-1">
          <div className="w-40">
            <p className="text-[11px] uppercase tracking-wide text-muted-foreground mb-1">{say("Mood in this trade")}</p>
            <TradeWords part="mood" id={t.id} symbol={t.symbol} mood={t.mood} planFollowed={t.planFollowed} />
          </div>
          <div className="w-40">
            <p className="text-[11px] uppercase tracking-wide text-muted-foreground mb-1">{say("On plan?")}</p>
            <TradeWords part="plan" id={t.id} symbol={t.symbol} mood={t.mood} planFollowed={t.planFollowed} />
          </div>
        </div>
        <p className="text-[11px] text-muted-foreground">{say("These are for this trade only.")} <Link href={`/day/${data.day}`} className="text-primary hover:underline">{say("The whole day has its own mood and plan on the Day page.")}</Link></p>
        <textarea value={note} onChange={e => setNote(e.target.value)} rows={4} maxLength={4000} aria-label={say("Note")}
          placeholder={say("Why you took it, how you felt, what you would do differently…")}
          className="w-full rounded-lg border border-border bg-background p-3 text-sm" />
        <div className="flex items-center gap-3">
          <Button size="sm" onClick={() => save.mutate()} disabled={save.isPending || note === (t.remarks ?? "")}>{say("Save note")}</Button>
          {save.isSuccess && <span className="text-xs text-muted-foreground">{say("Saved")}</span>}
          {save.isError && <span className="text-xs text-red-600">{say("Could not save. Try again.")}</span>}
        </div>
      </section>
    </div>
  );
}

function StepLink({ id, children }: { id: number | null; children: ReactNode }) {
  return id == null
    ? <Button size="sm" variant="outline" disabled>{children}</Button>
    : <Button size="sm" variant="outline" asChild><Link href={`/trade/${id}`}>{children}</Link></Button>;
}

const hh = (h: number) => `${String(h).padStart(2, "0")}:00`;
const hours = spanText;
function Compare({ text, bad, good, tip }: { text: string; bad?: boolean; good?: boolean; tip: () => ReactNode }) {
  return (
    <li className="tipped flex items-start gap-2" {...hover(tip)}>
      <span aria-hidden className="mt-0.5 grid h-4 w-4 shrink-0 place-items-center">{bad ? <CircleAlert className="h-4 w-4 text-red-500" /> : good ? <CircleCheck className="h-4 w-4 text-emerald-500" /> : <span className="h-2 w-2 rounded-full bg-muted-foreground/40" />}</span>
      <span><Tint text={text} /></span>
    </li>
  );
}
