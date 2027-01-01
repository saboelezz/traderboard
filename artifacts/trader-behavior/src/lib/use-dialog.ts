import { useEffect, useRef } from "react";

/** For a panel over the page: the keyboard starts in it and stays in it, Escape closes it, and afterwards the keyboard is back where it was. Spread it on the panel's box. */
export function useDialog(onClose: () => void) {
  const box = useRef<HTMLDivElement>(null), close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const before = document.activeElement, el = box.current!;
    el.focus({ preventScroll: true });
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !e.defaultPrevented) return close.current();
      if (e.key !== "Tab") return;
      const all = [...el.querySelectorAll<HTMLElement>("a[href], button:not(:disabled), input, select, textarea")].filter(x => x.offsetParent), at = document.activeElement;
      const next = e.shiftKey ? (at === all[0] || at === el) && all[all.length - 1] : at === all[all.length - 1] && all[0];
      if (next) { e.preventDefault(); next.focus(); }
    };
    document.addEventListener("keydown", key);
    return () => { document.removeEventListener("keydown", key); if (before instanceof HTMLElement) before.focus({ preventScroll: true }); };
  }, []);
  return { ref: box, tabIndex: -1, role: "dialog", "aria-modal": true } as const;
}
