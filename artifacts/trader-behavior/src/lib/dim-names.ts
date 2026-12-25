import { useBoardText } from "@/lib/board-text";
import { exchangeName } from "@/lib/coverage";
import type { Dim } from "@/lib/explore";
import { useReviewText, type ReviewKey } from "@/lib/review-text";
import { say } from "@/lib/say";

/** The ways trades can be split, and the names of what they split into. */
export const DIM_TITLES: Record<Dim, string> = {
  time: "Over time", coin: "Coins", habit: "Habits", held: "Time held", side: "Long and short", market: "Market", exchange: "Exchange", mood: "Mood", plan: "On plan or not",
};
const HELD_NAMES: Record<string, string> = { hour: "Under 1 hour", day: "1 to 24 hours", week: "1 to 7 days", longer: "Over 7 days" };
const capital = (s: string) => s.replace(/^./, c => c.toUpperCase());

/** Names of everything but time, which depends on the step (lib/chart-names.ts). */
export function useDimNames(): (d: Exclude<Dim, "time">, key: string) => string {
  const tx = useBoardText(), rv = useReviewText();
  return (d, k) => {
    if (d === "coin") return k;
    if (d === "exchange") return exchangeName(k);
    if (d === "held") return k ? say(HELD_NAMES[k]) : say("Not known");
    if (d === "habit") return k ? rv(k as ReviewKey) : say("No habit");
    if (k === "") return say("Not marked");
    if (d === "side") return k === "long" ? tx("long") : tx("short");
    if (d === "market") return k === "spot" || k === "futures" || k === "options" ? tx(k) : capital(say(k));
    return d === "plan" ? (k === "yes" ? say("On plan") : say("Off plan")) : capital(say(k));
  };
}
