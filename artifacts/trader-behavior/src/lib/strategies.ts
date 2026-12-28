import { listed, say } from "./say.ts";

/**
 * The strategies a customer can choose from: what each one is in plain words, how long its trades last, and the rules to start with.
 * It explains how others trade and never says which coin to buy. The books and studies behind each are in the library, where a work
 * names its strategies (scripts/research-library/strategies.json). The server checks trades against the rules: api-python/traderboard/plan.py.
 */

export type RuleId = "max_loss" | "max_hold" | "win_hold" | "max_size" | "max_per_day" | "stop_after_losses" | "wait_after_loss" | "no_night" | "buy_only";
export type Rules = Partial<Record<RuleId, number>>;
export type StrategyId = "scalp" | "day" | "reversion" | "swing" | "breakout" | "momentum" | "trend" | "dca" | "hold" | "own";
export type PlanMarket = "all" | "spot" | "futures";

/** "30 minutes", "12 hours", "14 days", "1 year" */
export function holdText(hours: number): string {
  if (hours < 1) return say("[n|# minute|# minutes]", { n: Math.max(1, Math.round(hours * 60)) });
  if (hours < 48) return say("[n|# hour|# hours]", { n: Math.round(hours) });
  return hours >= 8760 ? say("[n|# year|# years]", { n: Math.round(hours / 876) / 10 }) : say("[n|# day|# days]", { n: Math.round(hours / 24) });
}
const plain = (n: number) => String(Math.round(n * 10) / 10);

interface Rule {
  id: RuleId;
  /** {x} is where its number goes. */
  text: string;
  /** What can be chosen, and what it starts with. A rule without choices is on or off. */
  choices?: number[];
  start: number;
  shown: (n: number) => string;
  /** What a trade did instead, in a few words. */
  past: (n: number) => string;
  /** The study in the library that this rule rests on. */
  source?: string;
}
export const RULES: Rule[] = [
  { id: "max_loss", text: "Step out when the price goes {x}% against me", choices: [0.5, 1, 2, 3, 5, 8, 10, 15, 20, 30], start: 5, shown: plain, past: n => say("{n}% against you", { n: plain(n) }), source: "10.1093/rfs/hhx016" },
  { id: "max_hold", text: "Close a trade within {x}", choices: [0.25, 0.5, 1, 2, 4, 12, 24, 72, 120, 336, 720, 2160], start: 24, shown: holdText, past: n => say("open for {time}", { time: holdText(n) }), source: "10.2139/ssrn.94142" },
  { id: "win_hold", text: "Give a winning trade at least {x}", choices: [1, 4, 24, 72, 168, 720, 2160, 8760], start: 24, shown: holdText, past: n => say("a gain taken after {time}", { time: holdText(n) }), source: "10.1111/j.1540-6261.1985.tb05002.x" },
  { id: "max_size", text: "No trade bigger than {x} times my usual size", choices: [1.5, 2, 3, 5], start: 2, shown: plain, past: n => say("{n} times your usual size", { n: plain(n) }), source: "10.1111/j.1540-6261.2005.00723.x" },
  { id: "max_per_day", text: "Trades a day: at most {x}", choices: [1, 2, 3, 5, 8, 10, 20, 30], start: 5, shown: plain, past: n => say("trade number {n} of the day", { n }), source: "10.2139/ssrn.219228" },
  { id: "stop_after_losses", text: "Stop for the day after {x} losing trades", choices: [2, 3, 4, 5], start: 3, shown: plain, past: n => say("after {n} losses that day", { n }), source: "10.1111/j.1540-6261.2005.00723.x" },
  { id: "wait_after_loss", text: "Wait {x} minutes after a losing trade", choices: [15, 30, 60, 120], start: 30, shown: plain, past: n => say("{n} min after a loss", { n: Math.max(1, Math.round(n)) }), source: "10.1287/mnsc.36.6.643" },
  { id: "no_night", text: "No trades between midnight and 6 am", start: 1, shown: plain, past: () => say("opened at night"), source: "10.1111/j.1365-2869.2006.00487.x" },
  { id: "buy_only", text: "Only buy, never sell short", start: 1, shown: plain, past: () => say("a short trade") },
];
export const RULE = Object.fromEntries(RULES.map(r => [r.id, r])) as Record<RuleId, Rule>;
export const ruleText = (id: RuleId, n: number): string => say(RULE[id].text, { x: RULE[id].shown(n) });
export const pastText = (rules: Rules): string => listed((Object.entries(rules) as [RuleId, number][]).map(([id, n]) => RULE[id].past(n)));

export interface Strategy {
  id: StrategyId;
  name: string;
  line: string;
  /** How long its trades usually last, in words and in hours. */
  time: string;
  hours: [number, number] | null;
  how: [string, string, string];
  good: string;
  hard: string;
  market: PlanMarket;
  rules: Rules;
  /** Where a number of the rules comes from, when a source names it. */
  from?: string;
}
/** From the shortest trades to the longest. */
export const STRATEGIES: Strategy[] = [
  {
    id: "scalp", name: "Scalping", line: "Many very short trades, each for a small gain.", time: "Seconds to minutes", hours: [0.01, 0.25],
    how: ["Trade only the busiest coins, where buying and selling costs the least.", "Take small gains quickly, and close losers just as quickly.", "Rest when you get tired: this style needs your full attention."],
    good: "In busy markets, with low fees.", hard: "Fees. With so many small trades they can take the whole gain, so keep an eye on them in your statement.",
    market: "all", rules: { max_loss: 0.5, max_hold: 0.5, max_per_day: 20, stop_after_losses: 3, wait_after_loss: 15 },
  },
  {
    id: "day", name: "Day trading", line: "Open and close on the same day, and sleep without open trades.", time: "Minutes to hours", hours: [0.25, 14],
    how: ["Choose a few situations you know well, and wait for them.", "Set your limit before you enter.", "Close everything by the end of your day."],
    good: "On lively days, when the price makes clear moves.", hard: "It is the hardest style to live from: in large studies, most day traders lost money after costs. Few trades and a daily stop protect you while you learn.",
    market: "all", rules: { max_loss: 2, max_hold: 12, max_per_day: 5, stop_after_losses: 3, wait_after_loss: 30 },
  },
  {
    id: "reversion", name: "Mean reversion", line: "Buy after a sharp fall or sell after a sharp rise, expecting the price to come back to its average.", time: "A few days", hours: [24, 240],
    how: ["Find the price's own average, and how far it usually strays from it.", "Enter when it is unusually far away.", "Close when it is back near the average, or when your time is up."],
    good: "In calm markets that swing around one level.", hard: "Sometimes a fall is the start of a longer one. That is why this plan has a time limit.",
    market: "all", rules: { max_loss: 10, max_hold: 120, max_size: 1.5 }, from: "Connors and Alvarez found that tight limits made the results worse in their tests on stocks, so this limit starts wide.",
  },
  {
    id: "swing", name: "Swing trading", line: "Ride one swing of the price, from a few days to a few weeks.", time: "Days to weeks", hours: [48, 500],
    how: ["Look at the larger direction first.", "Enter after a pause or a small step back.", "Take your gain when the swing gets tired."],
    good: "In markets that move in waves.", hard: "Letting a short trade quietly turn into a long one. Your time limit helps you notice.",
    market: "all", rules: { max_loss: 5, max_hold: 336, max_size: 2 },
  },
  {
    id: "breakout", name: "Breakout trading", line: "Enter when the price leaves a range it was stuck in.", time: "Days to weeks", hours: [72, 1000],
    how: ["Mark the highest and the lowest price of the last weeks.", "Enter when the price moves beyond one of them.", "Step out if it falls back, and stay while it keeps going."],
    good: "When a quiet market wakes up.", hard: "False starts: some breakouts turn back at once. A small limit keeps each of them small.",
    market: "all", rules: { max_loss: 8, win_hold: 72, max_size: 2 }, from: "The 8% follows O'Neil, who sells any stock that falls 7 to 8% below the price he paid.",
  },
  {
    id: "momentum", name: "Momentum", line: "Hold what has done best lately, and change it as the leaders change.", time: "Weeks to months", hours: [336, 3000],
    how: ["Compare how coins did over the last weeks or months.", "Hold the strongest ones.", "Look again on set days, and replace those that fell behind."],
    good: "When the leaders keep leading.", hard: "Sharp turns of the whole market, when the strongest coins can fall the most.",
    market: "all", rules: { max_loss: 15, max_hold: 2160, max_size: 2 }, from: "The 90 days follow Jegadeesh and Titman, who measured stocks over 3 to 12 months.",
  },
  {
    id: "trend", name: "Trend following", line: "Join a move that is already under way, and stay while it lasts.", time: "Weeks to months", hours: [500, 6000],
    how: ["Wait until the price is clearly going one way.", "Enter in that direction, with a limit in case it turns.", "Let winners run, and close losers early."],
    good: "In long, steady moves, up or down.", hard: "When the price goes sideways, many small losses in a row are normal. Patience is the skill here.",
    market: "all", rules: { max_loss: 10, win_hold: 168, max_size: 2 },
  },
  {
    id: "dca", name: "Buying on a schedule", line: "The same amount on the same day, whatever the price. Also called dollar-cost averaging.", time: "Years", hours: [8760, 90_000],
    how: ["Choose an amount and a day, such as every Monday.", "Buy that amount each time, whether the price is up or down.", "Keep going."],
    good: "When you save a little regularly and like things calm.", hard: "In theory, investing everything at once does better when prices rise. The strength of a schedule is that you can keep to it.",
    market: "spot", rules: { buy_only: 1, max_per_day: 1, max_size: 1.5, win_hold: 8760 },
  },
  {
    id: "hold", name: "Buy and hold", line: "Buy what you believe in, and keep it for years.", time: "Years", hours: [8760, 90_000],
    how: ["Decide what you want to own, and how much.", "Buy it, and leave it alone.", "Look once in a while, not every hour."],
    good: "Over long times, when what you hold grows.", hard: "Deep falls on the way. It is easier with money you will not need for years.",
    market: "spot", rules: { buy_only: 1, win_hold: 8760, max_per_day: 2 },
  },
  {
    id: "own", name: "My own rules", line: "You already know how you want to trade. Set the rules that keep you steady.", time: "As you like", hours: null,
    how: ["Start with the rule you break most often.", "Keep it short: two or three rules you really follow.", "Change them on a calm day, not in the middle of a trade."],
    good: "When the rules are few, and really yours.", hard: "Keeping them right after a loss. That is what the gentle reminders are for.",
    market: "all", rules: { max_loss: 5, max_per_day: 5, wait_after_loss: 30 },
  },
];
export const strategyOf = (id: string | null | undefined): Strategy | undefined => STRATEGIES.find(s => s.id === id);

/** The strategy whose usual times are nearest to how long someone keeps a trade. It describes, and advises nothing. */
export function nearest(hours: number | null): StrategyId | null {
  if (!hours || hours <= 0) return null;
  const far = ({ hours: h }: Strategy) => (h ? Math.max(0, Math.log(h[0] / hours), Math.log(hours / h[1])) : Infinity);
  return STRATEGIES.reduce((a, b) => (far(b) < far(a) ? b : a)).id;
}
