import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useI18n } from "@/lib/i18n";
import { say } from "@/lib/say";
import { cn } from "@/lib/utils";

/** The moods a trader can pick for a trade or a day. The server knows the same list (api-python/traderboard/trade_story.py). */
export const MOODS = ["focused", "confident", "neutral", "distracted", "anxious"] as const;

const BOX = "h-7 w-full cursor-pointer appearance-none rounded-md border px-2 text-xs hover:border-primary focus-visible:outline-2 focus-visible:outline-primary disabled:opacity-60";
const EMPTY = "border-border bg-background text-muted-foreground";

/** One trade's mood and whether it was according to plan, saved as they are picked. `part` shows one of the two; `short` leaves an empty one a dash, for lists. */
export default function TradeWords({ id, symbol, mood, planFollowed, part, short }: {
  id: number; symbol: string; mood: string | null; planFollowed: boolean | null; part: "mood" | "plan"; short?: boolean;
}) {
  const qc = useQueryClient(), { t } = useI18n();
  // What was just picked, until the lists have loaded again with it.
  const [own, setOwn] = useState<{ mood: string | null; planFollowed: boolean | null } | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState("");
  const now = own ?? { mood, planFollowed };
  const save = async (change: { mood?: string | null; planFollowed?: boolean | null }) => {
    setBusy(true); setFailed(""); setOwn({ ...now, ...change });
    try {
      const r = await fetch(`/api/trade-story/${id}/journal`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(change) });
      if (!r.ok) throw new Error(String(r.status));
      await Promise.all(["board-trades", "trade-story", "positions-view"].map(k => qc.invalidateQueries({ queryKey: [k] })));
    } catch (e) {
      setFailed(e instanceof Error && e.message === "403" ? say("The example account can't be changed.") : say("Could not save. Try again."));
    } finally { setOwn(null); setBusy(false); }
  };
  const p = now.planFollowed;
  return (
    <>
      {part === "mood" ? (
        <select value={now.mood ?? ""} disabled={busy} onChange={e => void save({ mood: e.target.value || null })} aria-label={say("Mood in {symbol}", { symbol })}
          className={cn(BOX, now.mood ? "border-primary/50 bg-primary/10 font-medium text-foreground" : EMPTY)}>
          <option value="" className="bg-background text-foreground">{short ? "–" : say("Choose")}</option>
          {MOODS.map(m => <option key={m} value={m} className="bg-background text-foreground">{t(`dayview.${m}`)}</option>)}
        </select>
      ) : (
        <select value={p == null ? "" : p ? "yes" : "no"} disabled={busy} onChange={e => void save({ planFollowed: e.target.value ? e.target.value === "yes" : null })} aria-label={say("{symbol}: according to plan?", { symbol })}
          className={cn(BOX, p == null ? EMPTY : p ? "border-emerald-500 bg-emerald-500/15 font-medium text-emerald-800 dark:text-emerald-300" : "border-red-500 bg-red-500/15 font-medium text-red-800 dark:text-red-300")}>
          <option value="" className="bg-background text-foreground">{short ? "–" : say("Yes / No")}</option>
          <option value="yes" className="bg-background text-foreground">{say("Yes")}</option>
          <option value="no" className="bg-background text-foreground">{say("No")}</option>
        </select>
      )}
      {failed && <span role="alert" className="block whitespace-normal text-[11px] leading-4 text-red-600 dark:text-red-400">{failed}</span>}
    </>
  );
}
