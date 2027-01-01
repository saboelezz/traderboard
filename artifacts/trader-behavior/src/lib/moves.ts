/** A trader's moves with the marks that chess players write beside theirs: the colours of each mark, and five example moves, each with its verdict and what was behind it. */
export type Mark = "!" | "!!" | "?" | "??";
/** The circle and the sign in it. */
export const MARK: Record<Mark, [string, string]> = { "!": ["#34C78A", "#0F1C37"], "!!": ["#34C78A", "#0F1C37"], "??": ["#FF7A70", "#0F1C37"], "?": ["#F2B23E", "#0F1C37"] };
/** The light of the board while a move is read. */
export const MARK_MOOD: Record<Mark, string> = { "!": "#2f8fb8", "??": "#c9404c", "?": "#f0682c", "!!": "#1f9a7c" };
export const WEEK: [Mark, string, string, string][] = [
  ["!", "Followed the plan", "Good move", "Calm. You waited for your price and kept to your limit."],
  ["??", "Bought the top in excitement", "Blunder", "Excitement. The price had just jumped, and you jumped after it."],
  ["??", "Doubled the size after a loss", "Blunder", "Revenge. You wanted the money back at once."],
  ["?", "Sold the bottom in fear", "Lesson", "Fear. Your plan still had room, and you left early."],
  ["!!", "Waited, then kept the plan", "Best move", "Patience. The same feeling came back, and you let it pass."],
];
