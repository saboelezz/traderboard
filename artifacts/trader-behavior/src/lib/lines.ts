/**
 * TraderBoard's own lines. Each has a banner in public/share/<id>.jpg, drawn by scripts/banners.py, and "/?line=<id>" opens the
 * landing page on that line and shows that banner where the link is shared (api-server/src/lib/site.ts).
 */
export const LINES = [
  { id: "calm", line: "Calm is a strategy", more: "" },
  { id: "revenge", line: "Revenge is not a strategy", more: "" },
  { id: "patience", line: "Patience is also a move", more: "Some of your best trades are the ones you let pass." },
  { id: "emotions", line: "Stop losing to your emotions", more: "Every square is a trade. See which ones your emotions made." },
  { id: "opponent", line: "Your real opponent isn’t the market", more: "It’s the greed, fear and revenge on the other side of the board. TraderBoard shows you how they play." },
  { id: "slow", line: "Slow is a skill", more: "" },
  { id: "breathe", line: "Breathe before you trade", more: "" },
  { id: "board", line: "The market is your board", more: "Every trade is a move. See which ones you planned, and which ones you felt." },
  { id: "straight", line: "Think like a rook", more: "" },
  { id: "yours", line: "Your move", more: "" },
  { id: "swing", line: "The market will always swing. You don’t have to.", more: "" },
  { id: "plan", line: "No plan? No move.", more: "" },
  { id: "behind", line: "Meet the trader behind the trades", more: "Your patience, your hurry, your best days. It’s all in your own history." },
  { id: "review", line: "Review your trades like a chess player reviews a game", more: "Move by move, with a mark for each one." },
  { id: "result", line: "The market moves the price. Your habits move the result.", more: "" },
  { id: "shape", line: "Your habits have a shape", more: "Every square is a trade. The red towers are the ones your feelings built." },
  { id: "check", line: "Check your emotions before they check you", more: "TraderBoard points to the feeling behind the move." },
  { id: "remember", line: "Your trades remember what you forget", more: "The hour, the mood, the size after a loss. It’s all there, ready to read." },
  { id: "who", line: "Who made the move?", more: "Your plan, or your feelings? TraderBoard shows you the difference." },
  { id: "lesson", line: "Every trade leaves a lesson", more: "Even the hard ones. Especially the hard ones." },
  { id: "road", line: "Every trader knows this road. See where you are on it.", more: "" },
  { id: "why", line: "The chart shows what happened. TraderBoard shows why.", more: "" },
  { id: "fingerprint", line: "Your trades have a fingerprint", more: "The same habits, in the same places. See yours." },
  { id: "edges", line: "Every trader visits the edges. The calm ones come back.", more: "" },
  { id: "marks", line: "Every move gets its mark", more: "" },
  { id: "answers", line: "One set of trades. Two answers.", more: "" },
] as const;
