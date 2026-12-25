import { useMemo } from "react";
import { useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { coinOf } from "@/components/CoinLogo";
import { addDays } from "@/lib/chart-build";
import { getJson } from "@/lib/get-json";
import type { ReportTrade } from "@/lib/report";

type Loaded = { trades: Omit<ReportTrade, "coin">[] };
const ROOT = ["board-trades", "chart"];

/** Trades that are here already for longer dates hold these too, so a hover box seldom waits for the server. */
function kept(client: QueryClient, from: string, to: string) {
  let best: { data: Loaded; at: number } | null = null;
  for (const q of client.getQueryCache().findAll({ queryKey: ROOT })) {
    const [, , a, b] = q.queryKey as string[], data = q.state.data as Loaded | undefined;
    if (data && a <= from && b >= to && q.state.dataUpdatedAt > (best?.at ?? 0)) best = { data, at: q.state.dataUpdatedAt };
  }
  return best;
}

const ask = (from: string, to: string): Promise<Loaded> => getJson(`/api/board/trades?tile=custom:${from}:${to}`);
const withCoin = (t: Loaded["trades"][number]): ReportTrade => ({ ...t, coin: coinOf(t.symbol) });

/** The same trades for a click that needs them at once. Null when they could not be loaded. */
export async function loadTrades(client: QueryClient, from: string, to: string): Promise<ReportTrade[] | null> {
  const oldest = addDays(to, -3650), first = from < oldest ? oldest : from;
  const data = kept(client, first, to)?.data ?? await client.fetchQuery({ queryKey: [...ROOT, first, to], staleTime: 30_000, queryFn: () => ask(first, to) }).catch(() => null);
  return data?.trades.filter(t => t.day >= first && t.day <= to).map(withCoin) ?? null;
}

/** Every finished trade opened in these dates, shared by all pages. The server looks back ten years at most. Without dates yet, `enabled` must be false. */
export function useTrades(from: string, to: string, enabled = true) {
  const client = useQueryClient(), oldest = to && addDays(to, -3650), first = from < oldest ? oldest : from;
  const { data, isError, refetch } = useQuery<Loaded>({
    queryKey: [...ROOT, first, to], staleTime: 30_000, enabled,
    queryFn: () => ask(first, to),
    initialData: () => { const k = kept(client, first, to); return k ? { trades: k.data.trades.filter(t => t.day >= first && t.day <= to) } : undefined; },
    initialDataUpdatedAt: () => kept(client, first, to)?.at,
  });
  const trades = useMemo<ReportTrade[] | null>(() => data?.trades.map(withCoin) ?? null, [data]);
  return { trades, from: first, isError, refetch };
}

/** One trade, when any list that is here already has it. */
export function tradeHere(client: QueryClient, id: number): ReportTrade | null {
  for (const q of client.getQueryCache().findAll({ queryKey: ["board-trades"] })) {
    const t = (q.state.data as Loaded | undefined)?.trades?.find(x => x.id === id);
    if (t && "size" in t) return { ...t, coin: coinOf(t.symbol) };
  }
  return null;
}
