import type { ReactNode } from "react";
import { Link } from "wouter";
import { useQuery } from "@tanstack/react-query";
import { ArrowDownRight, ArrowRight, ArrowUpRight } from "lucide-react";
import { moneyTone } from "@/components/Amount";
import { dollars } from "@/lib/currency";
import { getJson } from "@/lib/get-json";
import { SPANS, short, type Span } from "@/lib/market-parts";
import { say, percent } from "@/lib/say";
import { cn } from "@/lib/utils";

/** Small pieces of the market, for Market Fundamentals and the page of one coin. */
export const spanName = (s: Span) => (s === "day" ? say("24 hours") : s === "week" ? say("7 days") : say("30 days"));

/** How much something rose (green, arrow up) or fell (red, arrow down). `points`: a change of a share. */
export function Move({ v, points, className }: { v: number | null; points?: boolean; className?: string }) {
  if (v == null) return <span className="text-muted-foreground">–</span>;
  const size = Math.abs(v) * 100, text = points ? size.toFixed(2) : percent(size.toFixed(1)), still = +size.toFixed(points ? 2 : 1) === 0, Icon = still ? ArrowRight : v > 0 ? ArrowUpRight : ArrowDownRight;
  return <bdi dir="ltr" className={cn("inline-flex items-center gap-0.5 whitespace-nowrap tabular-nums", still ? "text-muted-foreground" : moneyTone(v * 1e6), className)}><Icon role="img" aria-label={still ? say("no change") : v > 0 ? say("up") : say("down")} className="h-3.5 w-3.5 shrink-0" />{text}</bdi>;
}

export const Out = ({ href, children }: { href: string; children: ReactNode }) => <a href={href} target="_blank" rel="noopener noreferrer" className="underline">{children}</a>;

/** The words each source asks for beside its numbers. They stay as they are in every language. */
export const credit = (name: string) => (name === "CoinGecko" ? "Powered by CoinGecko" : name === "CoinMarketCap" ? "Data provided by CoinMarketCap.com" : name);

interface CoinNow { coin: { symbol: string; name: string; rank: number; price: number; size: number; change: Record<Span, number | null> } | null; by: string; page: string }
/** One line with a coin's price and size now, and who gave them. Nothing when it is not among the biggest coins or the market can't be read. */
export function CoinNow({ symbol }: { symbol: string }) {
  const { data } = useQuery<CoinNow>({ queryKey: ["market-coin", symbol], queryFn: () => getJson(`/api/market/coin?symbol=${encodeURIComponent(symbol)}`), staleTime: 15_000, refetchInterval: 20_000, retry: false });
  const c = data?.coin;
  if (!c) return null;
  const figure = (name: string, value: ReactNode) => <span className="whitespace-nowrap"><span className="text-muted-foreground">{name}</span> <span className="font-semibold">{value}</span></span>;
  return (
    <div className="flex flex-wrap items-center gap-x-5 gap-y-1 rounded-xl border border-border bg-card px-4 py-2 text-xs">
      <Link href="/fundamentals" className="font-semibold hover:text-primary hover:underline">{say("In the market now")}</Link>
      {figure(say("Price"), <bdi dir="ltr" className="tabular-nums">{dollars(c.price.toLocaleString("en-US", { maximumSignificantDigits: c.price >= 1000 ? 6 : 4 }))}</bdi>)}
      {SPANS.filter(s => c.change[s] != null).map(s => <span key={s}>{figure(spanName(s), <Move v={c.change[s]} />)}</span>)}
      {figure(say("Worth"), <bdi dir="ltr" className="tabular-nums">{dollars(short(c.size))}</bdi>)}
      {c.rank > 0 && figure(say("Place by size"), <bdi dir="ltr" className="tabular-nums">{c.rank}</bdi>)}
      <span className="ms-auto text-[11px] text-muted-foreground"><Out href={data.page}>{credit(data.by)}</Out></span>
    </div>
  );
}
