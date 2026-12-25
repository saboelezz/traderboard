import { useGuide } from "@/components/Guide";
import { say } from "@/lib/say";

/**
 * Two questions are easy to mix up: "did a habit show in these trades?" (dashboard, P&L statement)
 * and "is it really a habit of yours, or chance?" (Behavior page). The second needs many more
 * trades. Until there are enough, every page says so, by the one rule GET /api/guide answers with
 * (progress in api-python/traderboard/guide.py).
 */
export function useEarly() {
  const report = useGuide().data?.report;
  return report && !report.ready ? report : null;
}

/** What is still missing before the Behavior page can tell. Shows nothing once there is enough. */
export function StillNeeded({ className }: { className?: string }) {
  const r = useEarly();
  if (!r) return null;
  return (
    <p className={className}>
      {say("To tell a habit from chance, we need {e} winning trades, {e2} losing trades and {d} trading days, with open and close times. You have {w}, {l} and {c}.",
        { e: r.neededEach, e2: r.neededEach, d: r.neededDays, w: r.wins, l: r.losses, c: r.days })}
    </p>
  );
}
