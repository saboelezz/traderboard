import { useQuery } from "@tanstack/react-query";
import { getJson } from "@/lib/get-json";
import { say, when } from "@/lib/say";

/** What we have of each exchange and what is missing. Data: GET /api/coverage (api-python/traderboard/coverage.py). */
export interface Said { t: string; v?: Record<string, string | number> }
export interface CoverItem {
  id: string; exchange: string; group: "trades" | "money" | "balance"; name: string; state: "full" | "part" | "reading" | "refused" | "none";
  since: string | null; count: number; first: string | null; last: string | null; note: Said; fix?: Said;
}
export interface Coverage {
  items: CoverItem[]; stopped: { exchange: string; market: string; status: string; since: string | null }[]; start: string | null; today: string;
  counts: Record<CoverItem["state"], number>;
}
export const useCoverage = () => useQuery<Coverage>({ queryKey: ["coverage"], queryFn: () => getJson("/api/coverage"), staleTime: 30_000, refetchInterval: 60_000 });

export const EXCHANGE: Record<string, string> = { binance: "Binance", bybit: "Bybit", okx: "OKX", bitget: "Bitget", kucoin: "KuCoin", metatrader: "MetaTrader", mexc: "MEXC", gateio: "Gate.io" };
export const exchangeName = (e: string) => (e === "manual" ? say("Added by hand") : EXCHANGE[e] ?? e);
/** Why a futures or margin trade shows no leverage, or undefined when it is known. Binance only tells what a pair is set to now (api-server lib/leverage.ts). */
export const noLeverage = (t: { leverage?: number | null; instrumentType: string; exchange: string }) =>
  (t.leverage ?? 1) > 1 || t.exchange === "manual" || !/futures|margin/.test(t.instrumentType) ? undefined
    : t.exchange === "binance" && t.instrumentType === "futures" ? say("Binance does not tell the leverage of past trades. TraderBoard notes it while a trade is open, so new trades will have it.") : say("The exchange did not give the leverage of this trade.");
export const dayText = (d: string) => when(`${d.slice(0, 10)}T12:00:00Z`, { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
/** "Binance P2P deals", but "Binance Pay" as it is. */
export const itemName = (i: CoverItem) => { const e = exchangeName(i.exchange), n = say(i.name); return n.startsWith(e) ? n : `${e} ${n}`; };
/** Days inside a sentence, "2026-06-27", are written the reader's way. */
export const noteText = (s: Said) => say(s.t, s.v && Object.fromEntries(Object.entries(s.v).map(([k, v]) => [k, typeof v === "string" ? v.replace(/\d{4}-\d{2}-\d{2}/g, dayText) : v])));

/** The gaps a report should name: things that are only partly here, still arriving, or may not be read. Files start where the customer began them, which is no gap. */
export const gapsOf = (c: Coverage | undefined, group?: CoverItem["group"], from?: string) =>
  (c?.items ?? []).filter(i => (!group || i.group === group) && i.group !== "balance" && !i.id.endsWith(":files") && i.state !== "full" && i.state !== "none" && !(from && i.state === "part" && i.since && i.since <= from));
/** A gap in a few words: "Binance Pay before Jun 27, 2026". */
export const gapPart = (i: CoverItem) => i.state === "reading" ? say("{name} (still arriving)", { name: itemName(i) }) : i.state === "refused" ? say("{name} (the key may not read it)", { name: itemName(i) })
  : i.since ? say("{name} before {date}", { name: itemName(i), date: dayText(i.since) }) : say("{name} (part)", { name: itemName(i) });
/** The first few of them in one line. */
export const gapList = (gaps: CoverItem[]) => gaps.slice(0, 4).map(gapPart).join(" · ") + (gaps.length > 4 ? ` ${say("and {n} more", { n: gaps.length - 4 })}` : "");
export const gapText = (i: CoverItem) => `${itemName(i)}: ${i.state === "part" && i.since ? `${say("complete from {date}.", { date: dayText(i.since) })} ` : ""}${noteText(i.note)}`;
