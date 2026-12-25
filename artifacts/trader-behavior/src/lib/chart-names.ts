import type { ChartStep } from "@/lib/chart-build";
import { when } from "@/lib/say";

/** Names of the steps of a chart, on its axis and in full. */
const at = (d: string) => d + "T12:00:00";
export const slotName = (step: ChartStep, p: { from: string; to: string }) => {
  if (step === "month") return when(at(p.from), { month: "long", year: "numeric" });
  const day = (d: string) => when(at(d), { month: "short", day: "numeric", year: "numeric" });
  return p.from === p.to ? when(at(p.from), { weekday: "short", month: "short", day: "numeric", year: "numeric" }) : `${day(p.from)} – ${day(p.to)}`;
};
export const tick = (step: ChartStep, key: string) => (step === "month" ? when(at(key), { month: "short", year: "numeric" })
  : step === "quarter" ? `Q${Math.floor((Number(key.slice(5, 7)) - 1) / 3) + 1} ${key.slice(0, 4)}` : when(at(key), { month: "short", day: "numeric" }));
