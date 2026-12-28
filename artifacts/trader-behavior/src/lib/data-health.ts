import { useQuery } from "@tanstack/react-query";
import { getJson } from "@/lib/get-json";
import { learnWords } from "@/lib/pair-words";

/** A check of the trader's own trades, from GET /api/data-health (api-server/src/lib/data-health.ts). My Data shows where they come from on Import, and whether they are right on Source Health. */
export type CheckId = "no_close_time" | "no_result" | "no_fees" | "duplicates" | "stale_open" | "quiet_source";
export interface Example { id: number; openedAt: string; symbol: string; exchange: string; market: string }
export interface Source { exchange: string; market: string; trades: number; firstDay: string; lastDay: string; daysSinceLast: number; imported: number }
export interface Health {
  trades: number; finished: number; open: number; byHand: number; imported: number;
  sources: Source[];
  checks: { id: CheckId; count: number; examples: Example[] }[];
  issues: number;
}
export const useDataHealth = () => useQuery<Health>({ queryKey: ["data-health"], queryFn: async () => { const h: Health = await getJson("/api/data-health"); learnWords(h.sources); return h; } });

export const STALE_DAYS = 30;
export const QUIET_DAYS = 14;
