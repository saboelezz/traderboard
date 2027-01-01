import { useQuery } from "@tanstack/react-query";
import { getJson } from "./get-json";

/** The public research library (GET /api/library): for its own page, and for the pages that name some of its works. */
export type Stream = "strategies" | "biases" | "emotions" | "social" | "risk" | "markets" | "fixes";
export const STREAMS: Stream[] = ["strategies", "biases", "emotions", "social", "risk", "markets", "fixes"];
export interface Item {
  id: string; doi: string | null; url?: string; title: string; authors: string[]; more: boolean; year: number | null; venue: string | null;
  kind: "study" | "review" | "book"; cited: number; stream: Stream; topic: string;
  market: "crypto" | "stocks" | "futures" | "lab" | "general"; core: boolean; found?: string; habit?: string; strategies?: string[];
}
interface Data { built: string; source: string; items: Item[] }

export function useLibrary() {
  return useQuery<Data>({ queryKey: ["library"], queryFn: () => getJson("/api/library"), staleTime: 3_600_000 });
}
