import type { Pattern, PatternId, ReviewData } from "@/lib/review-data";
import { say } from "@/lib/say";

/** One rule to try for each habit, in the trader's own hands and easy to check afterwards. */
export const TRY: Record<PatternId, (p: Pattern) => string> = {
  quick_after_loss: () => say("After a loss, take a 30-minute break before your next trade."),
  bigger_after_loss: () => say("After a loss, stay with your usual size."),
  held_losers: () => say("Choose your exit before you open a trade, and close it there."),
  busy_days: p => (p.detail.usualPerDay ? say("Decide how many trades you want before the day starts. Your usual is {n}.", { n: Math.round(p.detail.usualPerDay) }) : say("Decide how many trades you want before the day starts.")),
  late_night: () => say("Leave trades between midnight and 6 am for the morning."),
  chasing: () => say("When a coin has just jumped, give it a day before you buy."),
  lottery: () => say("Keep coins that jump a lot to a small part of your money."),
  liquidated: () => say("Use less leverage, and set your exit well before the liquidation price."),
};
/** The habit with the most to gain from, if any. */
export const mainHabit = (data: ReviewData): Pattern | undefined =>
  data.patterns.find(p => p.id === (data.costliest ?? data.improve.find(r => r.kind === "habit")?.key));
