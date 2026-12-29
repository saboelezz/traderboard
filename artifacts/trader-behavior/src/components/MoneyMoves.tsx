import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "wouter";
import { ArrowDownToLine, ArrowUpFromLine, Zap } from "lucide-react";
import { Amount } from "@/components/Amount";
import { CoinLogo } from "@/components/CoinLogo";
import { hover } from "@/components/FollowTip";
import { TipBox } from "@/components/Tips";
import { amtSum } from "@/lib/currency";
import { getJson } from "@/lib/get-json";
import { listed, say, when, withoutBalance } from "@/lib/say";
import { cn } from "@/lib/utils";

/** Money that moved without a trade, and liquidations. Data: GET /api/tba/money-moves (api-server lib/binance-money.ts). */
interface Moves {
  known: boolean; since: string | null; all: { in: number; out: number }; in: number; out: number;
  unpriced: string[]; refused: string[]; readUntil?: string | null; count: number;
  moves: { id: number; at: string; via: string; coin: string; amount: number; value: number | null }[];
  futures: Record<"usdm" | "coinm", { in: number; out: number }>;
  funding: { paid: number; received: number }; referral?: number; rebate?: number;
  liquidations: { count: number; net: number; fees: number; trades: { id: number; symbol: string; side: "long" | "short"; at: string; net: number }[] };
}

const Plain = ({ v, className }: { v: number; className?: string }) => <bdi dir="ltr" className={cn("tabular-nums", className)}>{amtSum(Math.abs(v))}</bdi>;
const VIA: Record<string, () => string> = {
  crypto: () => say("Crypto transfer"), bank: () => say("Bank"), card: () => say("Card"), p2p: () => say("P2P"), pay: () => say("Binance Pay"),
};
const MISSING: Record<string, () => string> = {
  deposits: () => say("crypto deposits"), withdrawals: () => say("crypto withdrawals"), bank: () => say("bank transfers"), card: () => say("card purchases"), p2p: () => say("P2P"), pay: () => say("Binance Pay"),
};
const dateOf = (d: string) => when(d, { day: "numeric", month: "short", year: "numeric" });

/** The small sign on a trade the exchange liquidated. The word itself only shows when the mouse rests on it. */
export const Liquidated = ({ className }: { className?: string }) => (
  <span role="img" aria-label={say("Liquidated")} {...hover(() => <TipBox title={say("Liquidated")} />)}
    className={cn("inline-grid h-4 w-4 shrink-0 cursor-default place-items-center rounded-full bg-amber-500/15 align-middle text-amber-600 dark:text-amber-400", className)}>
    <Zap aria-hidden className="h-2.5 w-2.5 fill-current" />
  </span>
);

export function MoneyMoves({ from, to }: { from: string; to: string }) {
  const { data } = useQuery<Moves>({ queryKey: ["money-moves", from, to], queryFn: () => getJson(`/api/tba/money-moves?from=${from}&to=${to}`), staleTime: 60_000 });
  const [open, setOpen] = useState<"moves" | "liquidations" | null>(null);
  if (!data?.known) return null;
  const { liquidations: liq, funding, futures } = data;
  const net = data.in - data.out, allNet = data.all.in - data.all.out;
  const line = (label: string, v: React.ReactNode, note?: string) => (
    <div className="flex items-baseline justify-between gap-4 py-1.5 text-sm">
      <span className="min-w-0">{label}{note && <span className="block text-[11px] text-muted-foreground">{note}</span>}</span>
      <span className="shrink-0 font-semibold">{v}</span>
    </div>
  );
  const more = (key: "moves" | "liquidations", n: number) => n > 0 && (
    <button type="button" aria-expanded={open === key} onClick={() => setOpen(open === key ? null : key)} className="shrink-0 whitespace-nowrap text-xs font-semibold text-primary hover:underline">
      {open === key ? say("Hide the list") : say("Show all {n}", { n })}
    </button>
  );
  const mt = !!withoutBalance(); // no Binance words for someone who trades only on MetaTrader
  const between = (["usdm", "coinm"] as const).filter(w => futures[w].in || futures[w].out);
  return (
    <section className={cn("grid gap-3", !mt && "lg:grid-cols-2")}>
      <div className="space-y-2 rounded-xl border border-border bg-card p-4">
        <div className="flex items-baseline justify-between gap-3"><h3 className="font-semibold">{say("Money in and out")}</h3><span className="flex gap-3"><Link href="/payments" className="text-xs font-semibold text-primary hover:underline">{say("Open the page")}</Link>{more("moves", data.count)}</span></div>
        <div className="divide-y divide-border" {...hover(() => (
          <TipBox title={say("Money in and out")} sub={say("All your dates")} lines={[{ name: say("You put in"), value: <Plain v={data.all.in} /> }, { name: say("You took out"), value: <Plain v={data.all.out} /> }, { name: allNet >= 0 ? say("Still in") : say("Taken out beyond what you put in"), value: <Plain v={allNet} />, strong: true }]} />
        ))}>
          {line(say("You put in"), <Plain v={data.in} />)}
          {line(say("You took out"), <Plain v={data.out} />)}
          {line(net >= 0 ? mt ? say("Still in") : say("Left on Binance from these dates") : say("Taken out beyond what you put in"), <Plain v={net} />)}
        </div>
        {data.since && <p className="rounded-lg bg-muted/60 px-3 py-2 text-xs">
          {say("Since {date} you put in {in} and took out {out}.", { date: dateOf(data.since), in: amtSum(data.all.in), out: amtSum(data.all.out) })}{" "}
          {data.readUntil ? say("Still reading: done up to {date}. This will change.", { date: dateOf(data.readUntil) }) : allNet >= 0 ? say("So {money} of your own money went in and has not come out.", { money: amtSum(allNet) }) : mt ? say("That is {money} more out than in.", { money: amtSum(-allNet) }) : say("That is {money} more out than in. Money that Binance no longer lists, such as older P2P buys, is missing here, so you may have put in more.", { money: amtSum(-allNet) })}
        </p>}
        {open === "moves" && (
          <ul className="max-h-80 divide-y divide-border overflow-y-auto text-xs">
            {data.moves.map(m => (
              <li key={m.id} className="flex items-center gap-2 py-1.5" {...hover(() => (
                <TipBox title={m.amount > 0 ? say("In") : say("Out")} sub={VIA[m.via]?.() ?? m.via} lines={[{ name: say("Time"), value: when(m.at, { dateStyle: "medium", timeStyle: "short" }) }, { name: say("Amount"), value: <bdi dir="ltr">{Math.abs(m.amount).toLocaleString("en-US", { maximumSignificantDigits: 10 })} {m.coin}</bdi> }, m.value !== null && { name: say("Worth"), value: <Plain v={m.value} />, strong: true }]} />
              ))}>
                {m.amount > 0 ? <ArrowDownToLine aria-hidden className="h-3.5 w-3.5 text-primary" /> : <ArrowUpFromLine aria-hidden className="h-3.5 w-3.5 text-muted-foreground" />}
                <span className="min-w-0 flex-1"><span className="block truncate">{m.amount > 0 ? say("In") : say("Out")} · {VIA[m.via]?.() ?? m.via}</span><span className="text-muted-foreground">{dateOf(m.at)}</span></span>
                <bdi dir="ltr" className="text-muted-foreground">{Math.abs(m.amount).toLocaleString("en-US", { maximumSignificantDigits: 6 })} {m.coin}</bdi>
                <span className="w-16 shrink-0 text-end font-medium">{m.value === null ? "–" : <Plain v={m.value} />}</span>
              </li>
            ))}
            {data.count > data.moves.length && <li className="py-1.5 text-muted-foreground">{say("Only the latest {n} are listed.", { n: data.moves.length })}</li>}
          </ul>
        )}
        <p className="text-[10px] text-muted-foreground">
          {!mt && say("Each amount is at the price of its day. Binance shares P2P only for the last 6 months and Pay for the last 18.")}
          {data.unpriced.length > 0 && <> {say("No price found, so not counted: {coins}", { coins: listed(data.unpriced.slice(0, 8)) })}</>}
          {data.refused.length > 0 && <> {say("Your key could not read: {list}.", { list: listed([...new Set(data.refused)].map(r => MISSING[r]?.() ?? r)) })}</>}
        </p>
      </div>

      {!mt && <div className="space-y-2 rounded-xl border border-border bg-card p-4">
        <div className="flex items-baseline justify-between gap-3"><h3 className="font-semibold">{say("Liquidations and futures costs")}</h3>{more("liquidations", liq.count)}</div>
        <div className="divide-y divide-border">
          {line(say("Liquidated trades"), liq.count, liq.count ? undefined : say("None in these dates."))}
          {liq.count > 0 && line(say("Result of those trades"), <Amount v={liq.net} />, say("After fees, funding and what the liquidation cost."))}
          {liq.fees > 0.005 && line(say("Liquidation clearance fees"), <Amount v={-liq.fees} />)}
          {line(say("Funding fees paid"), <Amount v={-funding.paid} />)}
          {line(say("Funding fees received"), <Amount v={funding.received} />)}
          {(data.rebate ?? 0) > 0.005 && line(say("Referral discount"), <Amount v={data.rebate!} />, say("Part of your own fees, paid back to you."))}
          {(data.referral ?? 0) > 0.005 && line(say("Referral commission"), <Amount v={data.referral!} />, say("Earned from people you invited, not from your own fees."))}
          {between.map(w => <div key={w}>{line(w === "usdm" ? say("Moved into USD futures") : say("Moved into COIN-M futures"), <Plain v={futures[w].in} />, say("Moved back out: {money}", { money: amtSum(futures[w].out) }))}</div>)}
        </div>
        {open === "liquidations" && (
          <ul className="max-h-80 divide-y divide-border overflow-y-auto text-xs">
            {liq.trades.map(t => (
              <li key={t.id}><Link href={`/trade/${t.id}`} className="flex items-center gap-2 py-1.5 hover:bg-muted/50">
                <CoinLogo symbol={t.symbol} size={20} className="" />
                <span className="min-w-0 flex-1"><bdi dir="ltr" className="block truncate font-medium text-primary">{t.symbol}</bdi><span className="text-muted-foreground">{t.side === "long" ? say("Long") : say("Short")} · {dateOf(t.at)}</span></span>
                <Amount v={t.net} className="font-semibold" />
              </Link></li>
            ))}
          </ul>
        )}
        <p className="text-[10px] text-muted-foreground">{say("Moves between your own Binance wallets do not change what you own.")}</p>
      </div>}
    </section>
  );
}
