import { useLayoutEffect, useState } from "react";

/**
 * Someone whose device asks for less motion sees the quiet version of every picture: nothing flies, turns or waves, and one thing fades into
 * the next. Who would like to see them move all the same says so on the landing page (Hero.tsx), and this device remembers it.
 */
const KEY = "tb_motion", asked = matchMedia("(prefers-reduced-motion: reduce)");
let moves = false;
try { moves = localStorage.getItem(KEY) === "1"; } catch { /* private mode */ }
export const noMotion = () => asked.matches && !moves;

/** The looks (index.css) ask the device itself, so each of their rules about motion is told of the choice. */
const first = new Map<CSSMediaRule, string>();
function tell(rules: CSSRuleList) {
  for (const rule of rules) {
    if (rule instanceof CSSMediaRule && (first.has(rule) || rule.media.mediaText.includes("reduced-motion"))) {
      const text = first.get(rule) ?? rule.media.mediaText;
      first.set(rule, text);
      rule.media.mediaText = moves ? text.replace(/\(prefers-reduced-motion: (\w+)[^)]*\)/, (_, less) => (less === "reduce" ? "(width < 0px)" : "(width >= 0px)")) : text;
    }
    if ("cssRules" in rule) tell(rule.cssRules as CSSRuleList);
  }
}

/** Whether this device asks for less motion, whether everything moves all the same, and how to change that. */
export function useMotion() {
  const [on, set] = useState(moves);
  useLayoutEffect(() => { if (asked.matches && (on || first.size)) for (const sheet of document.styleSheets) try { tell(sheet.cssRules); } catch { /* not ours */ } }, [on]);
  const choose = (to: boolean) => {
    moves = to; set(to);
    try { if (to) localStorage.setItem(KEY, "1"); else localStorage.removeItem(KEY); } catch { /* private mode */ }
  };
  return [asked.matches, on, choose] as const;
}
