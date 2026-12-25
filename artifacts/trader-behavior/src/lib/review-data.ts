import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { parseISO } from "date-fns";
import { getJson } from "@/lib/get-json";
import { useI18n } from "@/lib/i18n";
import { shortYear } from "@/lib/say";

/** What GET /api/review answers (api-python/traderboard/review.py). Review tells it as a story; Behavior shows its habits in full, the calendar its days. */
export type PatternId = "quick_after_loss" | "bigger_after_loss" | "held_losers" | "busy_days" | "late_night" | "chasing" | "lottery" | "liquidated";
export interface Totals { trades: number; finished: number; open: number; wins: number; losses: number; fees: number; net: number; winRate: number | null; tradingDays: number }
export interface Pattern {
  id: PatternId; trades: number; net: number; avgNet: number | null; winRate: number | null;
  others: number; otherAvgNet: number | null; otherWinRate: number | null; comparable: boolean;
  detail: Record<string, number | null>;
}
export interface Group { key: string; days: number; net: number; avgNet: number }
export interface DayRow {
  date: string; weekday: number; trades: number; finished: number; wins: number; losses: number; net: number; fees: number;
  patterns: PatternId[]; mood: string | null; sleep: string | null; planFollowed: boolean | null; noted: boolean;
}
export interface Highlight { kind: "coin" | "side" | "held" | "mood" | "sleep" | "plan" | "habit"; key: string; net: number; trades?: number; days?: number }
export interface ReviewData {
  worked: Highlight[]; improve: Highlight[];
  from: string; to: string; dayCount: number; latestTradeDay: string | null;
  previous: { from: string; to: string; soFar: boolean; totals: Totals };
  totals: Totals; bestDay: { date: string; net: number } | null; worstDay: { date: string; net: number } | null;
  patterns: Pattern[]; /** Finished trades that show more than one habit. */ overlap: number; costliest: PatternId | null; liquidationsUnread?: boolean;
  feelings: { tradingDays: number; notedTradingDays: number; mood: Group[]; sleep: Group[]; plan: Group[] };
  weekdays: { weekday: number; days: number; trades: number; wins: number; losses: number; net: number }[];
  days: DayRow[];
}

export const useReviewData = ({ from, to }: { from: string; to: string }) =>
  useQuery<ReviewData>({ queryKey: ["review", from, to], queryFn: () => getJson(`/api/review?from=${from}&to=${to}`) });

/** Days and weekdays by name, with Western digits in every language. */
export function useDayNames() {
  const { lang } = useI18n();
  const locale = `${lang}-u-nu-latn`;
  return useMemo(() => {
    const dayFmt = new Intl.DateTimeFormat(locale, { weekday: "short", day: "numeric", month: "short" });
    const fullFmt = new Intl.DateTimeFormat(locale, { day: "numeric", month: "long", year: "numeric" });
    const rangeFmt = new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", year: "numeric" });
    const weekdayFmt = new Intl.DateTimeFormat(locale, { weekday: "long" });
    return {
      // The year only when it is not this one.
      day: (d: string) => shortYear((d.slice(0, 4) === String(new Date().getFullYear()) ? dayFmt : rangeFmt).format(parseISO(d))),
      full: (d: string) => shortYear(fullFmt.format(parseISO(d))),
      range: (a: string, b: string) => shortYear(rangeFmt.formatRange(parseISO(a), parseISO(b))),
      // 1 Jan 2023 was a Sunday.
      weekday: (w: number) => weekdayFmt.format(new Date(2023, 0, 1 + w)),
    };
  }, [locale]);
}
/** The days a mood, a night's sleep or keeping to the plan was noted on, biggest result first. */
export const daysWith = (days: DayRow[], kind: "mood" | "sleep" | "plan", key: string): DayRow[] => days
  .filter(d => d.finished > 0 && (kind === "mood" ? d.mood === key : kind === "sleep" ? d.sleep === key : d.planFollowed === (key === "yes")))
  .sort((a, b) => Math.abs(b.net) - Math.abs(a.net));
