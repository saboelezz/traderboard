import { useQuery } from "@tanstack/react-query";
import { localDay } from "./dates.ts";
import { getJson } from "./get-json.ts";

/** The open trades and how each is doing, from GET /api/positions-view (api-python/traderboard/positions.py). */
export interface OpenTrade {
  id: number; openedAt: string; symbol: string; exchange: string; market: string; side: "long" | "short"; leverage: number | null; /** Prices are in dollars, amounts in the display currency. */ entryPrice: number; quantity: number; lots: number | null;
  /** How much of it is still in the account, when a part has left. */
  part: number | null; size: number; price: number | null; /** The price and result come from the customer's own MetaTrader. */ told?: boolean; /** Or from a report, saved at this moment. */ asOf?: string | null; moved: number | null; fees: number; result: number | null; hoursOpen: number;
  /** Its column in "How long you keep a trade". */
  step: number; timesSize: number | null; usualSize: number | null; timesLoss: number | null; status: "normal" | "longer" | "held" | "unknown";
  note: string | null; mood: string | null; planFollowed: boolean | null; tags: string[];
}
export interface Part { trades: number; wins: number; net: number }
export interface Usual {
  market: string; winHours: number | null; limitHours: number | null; loseHours: number | null; size: number | null; loss: number | null; winners: number; trades: number;
  steps: Part[]; /** Up to column `step` the trades made money together, from it on they lost it. */ turn: { step: number; before: Part; after: Part } | null;
}
export interface Gone { id: number; openedAt: string; symbol: string; exchange: string; quantity: number; size: number; went: "futures" | "sent" | null }
export interface OpenView { open: OpenTrade[]; size: number; result: number | null; priced: number; /** What a dollar is in the display currency today. */ rate: number; last: { id: number; symbol: string; net: number; closedAt: string } | null; usual: Usual[]; gone: Gone[]; by?: string; page?: string }

/** Asked again every half minute while something is open, every ten seconds while MetaTrader tells its own prices. */
export const useOpenTrades = (enabled = true) => useQuery<OpenView>({
  queryKey: ["positions-view"], queryFn: () => getJson("/api/positions-view"), staleTime: 5_000, enabled,
  refetchInterval: q => { const open = q.state.data?.open ?? []; return open.some(r => r.told && !r.asOf) ? 10_000 : open.length ? 30_000 : false; },
});

/** Those a dashboard card is about: opened in its dates, and let through by the control row (trade_filter in api-python/traderboard/trades.py). */
export function openIn(open: OpenTrade[], { from, to }: { from: string; to: string }, f: { q: string; exchange: string; market: string; side: string }): OpenTrade[] {
  const plain = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, "").replace(/^10{3,}(?=[A-Z])/, ""), is = (want: string, have: string) => !want || want.toLowerCase() === have.toLowerCase();
  return open.filter(r => { const day = localDay(new Date(r.openedAt)); return day >= from && day <= to && plain(r.symbol).startsWith(plain(f.q)) && is(f.exchange, r.exchange) && is(f.market, r.market) && is(f.side, r.side); });
}
/** Their result so far together, null while no price is known for any of them. */
export const soFar = (rows: OpenTrade[]): number | null => { const known = rows.flatMap(r => r.result ?? []); return known.length ? known.reduce((a, v) => a + v, 0) : null; };
