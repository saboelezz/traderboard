import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "wouter";
import { Wallet } from "lucide-react";
import { LiveSince } from "@/components/Live";
import { CoinLogo } from "@/components/CoinLogo";
import { amtSum } from "@/lib/currency";
import { getJson } from "@/lib/get-json";
import { inExample } from "@/lib/example";
import { listed, say, when, withoutBalance } from "@/lib/say";
import { cn } from "@/lib/utils";

/** What the connected exchange accounts are worth: the data and small pieces. The page is components/Assets.tsx.
 *  Data: GET /api/tba/balance (api-python/traderboard/balance.py). */
export interface Account { id: string; exchange: string; account: string; total: number; coins: { coin: string; amount: number; usd: number }[]; unpriced: string[]; readAt: string; live?: boolean }
/** One day: what the accounts were worth, by account and by coin ("$" is all dollar coins, "" the rest), and why that changed since the day before. */
export interface BalanceDay {
  day: string; total: number; parts: Record<string, number>; coins: Record<string, number>;
  in: number; out: number; futures: number; price: number; costs: number; other: number;
  /** Read from the exchange, not worked out. */
  real: boolean;
}
/** start + in - out + result + fee + funding + forced + cost + price + other = end. */
export interface Change {
  since: string; start: number; end: number; change: number; in: number; out: number; result: number; fee: number; funding: number; forced: number; cost: number; price: number; other: number;
}
export interface CoinRow { coin: string; start: { amount: number; usd: number }; end: { amount: number; usd: number }; price: number; futures: number; in: number; out: number; bought: number; sold: number; other: number }
/** From when every day is known, what older ones wait for, and how the futures records compare with the exchange. */
export interface Exact { since: string; built: string | null; why: string; proof: { since: string; moved: number; off: number; percent: number } | null }
export interface BalanceData {
  /** Trades that look open, though the coin is no longer in the account. */
  gone: { symbol: string; asset: string; id: number }[];
  connected: boolean; currency: string; /** What one dollar is in that currency. */ dollar?: number; accounts: Account[]; days: BalanceDay[]; change: Change | null; coins: CoinRow[]; exact: Exact | null;
  /** Deposits and withdrawals are read for at least one connected exchange. */
  movesKnown?: boolean;
}
/** Brings the balance in: an exchange to connect, or the MetaTrader report once more. */
export function BringBalance({ className }: { className?: string }) {
  const mt = !!withoutBalance();
  return <Link href={mt ? "/import?way=mt" : "/import?way=api"} className={cn("text-primary hover:underline", className)}>{mt ? say("Send your report again") : say("Connect an exchange")}</Link>;
}
export const useBalance = (from: string, to: string, enabled = true) => useQuery<BalanceData>({
  queryKey: ["balance", from, to], queryFn: () => getJson(`/api/tba/balance?from=${from}&to=${to}`), staleTime: 60_000, enabled,
});

/** The balance of this moment, asked again every few seconds while the page is in view. Data: GET /api/tba/live (api-server lib/live-balance.ts). */
interface Live { connected: boolean; live: boolean; currency: string; accounts: Account[]; readAt: string | null }
export const useLive = () => useQuery<Live>({ queryKey: ["live-balance"], queryFn: () => getJson("/api/tba/live"), staleTime: 5_000, refetchInterval: 10_000, refetchIntervalInBackground: false, refetchOnWindowFocus: "always", enabled: !inExample });
/** The live accounts where there are any, else the last saved ones. */
export const useNow = (saved: Account[] | undefined) => { const { data } = useLive(); return data?.accounts.length ? data.accounts : saved ?? []; };

/** "Live · 4 s ago", or since when the numbers stand still. */
export function LiveMark() {
  const { data, dataUpdatedAt } = useLive();
  if (!data?.readAt) return null;
  const old = data.accounts.filter(a => !a.live);
  return <LiveSince age={(dataUpdatedAt - Date.parse(data.readAt)) / 1000} got={dataUpdatedAt} within={90} live={data.live} title={old.length ? say("Not live now: {list}", { list: listed(old.map(accountName)) }) : undefined} />;
}

/** One line at the top of the dashboard: what the trader owns now, everywhere. */
export function LiveWorth() {
  const { data } = useLive();
  if (!data?.connected || !data.accounts.length) return null;
  const coins = new Map<string, number>();
  for (const a of data.accounts) for (const c of a.coins) coins.set(c.coin, (coins.get(c.coin) ?? 0) + c.usd);
  const top = [...coins].filter(([, v]) => v > sumOf(data.accounts) / 10_000).sort((a, b) => b[1] - a[1]), places = withMoney(data.accounts);
  return (
    <Link href="/assets" className="flex flex-wrap items-center gap-x-5 gap-y-1.5 rounded-xl border border-border bg-card px-4 py-2.5 text-sm hover:bg-muted/40">
      <span className="inline-flex items-center gap-2"><Wallet aria-hidden className="h-4 w-4 text-primary" />{say("You own now")} <Money v={sumOf(data.accounts)} className="text-lg font-bold" /></span>
      <LiveMark />
      {top.length > 0 && <span className="flex flex-wrap gap-x-4 text-xs">{top.slice(0, 5).map(([coin, v]) => <span key={coin}><CoinLogo symbol={coin} size={14} className="me-1" />{coin} <Money v={v} className="text-muted-foreground" /></span>)}{top.length > 5 && <span className="text-muted-foreground">{say("and {n} more", { n: top.length - 5 })}</span>}</span>}
      <span className="ms-auto text-xs text-primary">{places.length > 1 ? say("In {n} places", { n: places.length }) : say("See details")}</span>
    </Link>
  );
}

const NAMES: Record<string, string> = { binance: "Binance", bybit: "Bybit", okx: "OKX", bitget: "Bitget", kucoin: "KuCoin", metatrader: "MetaTrader" };
export const accountName = (a: Pick<Account, "exchange" | "account">) =>
  `${NAMES[a.exchange] ?? a.exchange} · ${a.account === "spot" ? say("Spot") : a.account === "futures" ? say("Futures") : a.account === "all" ? say("Spot and futures") : a.account}`;
/** Empty wallets are read too, but only shown when there is nothing else. */
export const withMoney = (list: Account[]) => { const all = list.reduce((a, b) => a + Math.abs(b.total), 0), some = list.filter(a => Math.abs(a.total) > all / 100_000); return some.length ? some : list.slice(0, 1); };
export const Money = ({ v, className }: { v: number; className?: string }) => <bdi dir="ltr" className={cn("tabular-nums", className)}>{amtSum(Math.abs(v))}</bdi>;
export const sumOf = (list: Account[]) => list.reduce((a, b) => a + b.total, 0);

/** Coins that were bought and left the account without a sale. Open Trades says where they went. */
export function GoneNote({ gone }: { gone: BalanceData["gone"] }) {
  if (!gone?.length) return null;
  return (
    <p className="rounded-lg bg-muted px-3 py-2 text-xs">
      {say("Bought and never sold, but not in your account any more:")}{" "}
      {gone.map((g, i) => <span key={g.asset}>{i > 0 && ", "}<Link href={`/trade/${g.id}`} className="font-semibold text-primary hover:underline">{g.asset}</Link></span>)}.{" "}
      <Link href="/positions" className="font-semibold text-primary hover:underline">{say("See where they went")}</Link>
    </p>
  );
}
