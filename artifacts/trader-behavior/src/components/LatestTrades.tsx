import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { useGuide } from "@/components/Guide";
import { useReviewText } from "@/lib/review-text";
import { say, when } from "@/lib/say";

/**
 * For a page with no finished trades in its dates: when the latest one was, and a way there (`around` in lib/dates.ts gives the dates).
 * Without any finished trade only `children`, the page's own words, are shown; the notice above every page says where to start.
 */
export function LatestTrades({ dates, onGo, children }: { dates?: { from: string; to: string }; onGo: (day: string) => void; children?: ReactNode }) {
  const last = useGuide().data?.lastFinished, rx = useReviewText();
  if (!last || (dates && last >= dates.from && last <= dates.to)) return <>{children}</>;
  return (
    <div role="status" data-testid="latest-trades" className="flex flex-wrap items-center gap-3 rounded-xl border border-border bg-card p-4 text-sm">
      <p className="min-w-0 flex-1 basis-56">{say("No finished trades in these dates. Your latest one is from {date}.", { date: when(last + "T12:00:00", { dateStyle: "long" }) })}</p>
      <Button size="sm" onClick={() => onGo(last)}>{rx("goThere")}</Button>
    </div>
  );
}
