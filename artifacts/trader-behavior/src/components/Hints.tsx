import { useEffect, type ReactNode } from "react";
import { Tint } from "@/components/Amount";
import { TIPS, hideTip, showTip } from "@/components/FollowTip";
import { TipBox, linkTip } from "@/components/Tips";
import { entry, type Term } from "@/lib/glossary";
import { useI18n } from "@/lib/i18n";
import { say } from "@/lib/say";

/**
 * Gives every page the hover box without a word in the pages themselves: a link to a trade, a day or a list shows
 * what is behind it, an ⓘ its explanation, and anything with a `title` that text in place of the browser's own box.
 */
export default function Hints() {
  const { lang } = useI18n();
  useEffect(() => {
    let now: Element | null = null, title: string | null = null;
    /** The browser would show a title in its own box as well, so it is taken off while the mouse is there. */
    const back = () => {
      if (now && title != null) { now.removeAttribute("data-hint"); if (!now.hasAttribute("title")) now.setAttribute("title", title); }
      title = null;
    };
    const bodyOf = (el: Element): (() => ReactNode) | null => {
      const term = el.getAttribute("data-info"), href = el.tagName === "A" ? el.getAttribute("href") : null, text = title;
      if (term) { const e = entry(term as Term, lang); return () => <TipBox title={e.title} hint={say("Click for more")}><p><Tint text={e.text} /></p></TipBox>; }
      const link = href ? linkTip(href) : null;
      return link ? () => link : text ? () => <p className="whitespace-pre-line">{text}</p> : null;
    };
    const over = (e: PointerEvent) => {
      if (e.pointerType === "touch") return;
      const el = (e.target as Element | null)?.closest?.(TIPS) ?? null;
      if (el === now) return;
      if (now) { back(); hideTip(now); now = null; }
      if (!el || el.hasAttribute("data-own-tip")) return;
      now = el;
      title = el.getAttribute("title");
      if (title != null) { el.removeAttribute("title"); el.setAttribute("data-hint", ""); }
      const body = bodyOf(el);
      if (body) showTip({ of: el, body });
    };
    // A click can change what the title says, so the page gets it back first.
    let finger = false;
    const down = (e: PointerEvent) => { back(); now = null; finger = e.pointerType === "touch"; };
    // A finger cannot rest on a word: a tap shows its title, unless the tap already does something else.
    const tap = (e: MouseEvent) => {
      const el = finger ? (e.target as Element).closest(TIPS) : null, text = el?.getAttribute("title");
      if (el && text && !el.closest("button, a, label, select, input, summary")) showTip({ of: el, body: () => <p className="whitespace-pre-line">{text}</p> });
    };
    const out = (e: PointerEvent) => { if (!e.relatedTarget && now) { back(); hideTip(now); now = null; } };
    document.addEventListener("pointerover", over, { passive: true });
    document.addEventListener("pointerout", out, { passive: true });
    document.addEventListener("pointerdown", down, true);
    document.addEventListener("click", tap);
    return () => { back(); document.removeEventListener("pointerover", over); document.removeEventListener("pointerout", out); document.removeEventListener("pointerdown", down, true); document.removeEventListener("click", tap); };
  }, [lang]);
  return null;
}
