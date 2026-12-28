/**
 * Whether this account trades only on MetaTrader, so the pages speak of pairs instead of coins.
 * shortcut: learnt on My Data, where every import ends, and kept in this browser; a new browser says "coin" until My Data is opened.
 */
import { exampleKind } from "./example";
import { setPairWords } from "./say";

const KEY = "tb_pairs";
if (exampleKind) setPairWords(exampleKind === "mt");
else try { setPairWords(localStorage.getItem(KEY) === "1"); } catch { /* no storage: coins */ }

export function learnWords(sources: { exchange: string }[]): void {
  if (exampleKind) return;
  const on = sources.length > 0 && sources.every(s => s.exchange === "metatrader");
  setPairWords(on);
  try { localStorage.setItem(KEY, on ? "1" : "0"); } catch { /* only for this visit */ }
}
