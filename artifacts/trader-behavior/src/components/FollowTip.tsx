import { useEffect, useLayoutEffect, useMemo, useRef, useState, type FocusEvent, type MouseEvent, type ReactNode } from "react";
import { useLocation } from "wouter";

/**
 * The one hover box of the whole site. It waits a quarter of a second on everything the mouse rests on, then shows
 * and follows the mouse. Nothing in it is worked out before it shows, so moving across a page costs nothing.
 */
export const HOVER_DELAY = 250;
interface Tip {
  /** What it is about: another one starts the wait again. */
  of: unknown;
  body: () => ReactNode;
  /** Where to show it when there is no mouse. */
  at?: { x: number; y: number };
}
let put: (t: Tip) => void = () => {};
let drop: (of?: unknown) => void = () => {};
export const showTip = (t: Tip): void => put(t);
/** Takes the box away; with `of`, only when it is about that. */
export const hideTip = (of?: unknown): void => drop(of);

/** Everything that has something to say. The innermost one speaks (components/Hints.tsx). */
export const TIPS = "[data-own-tip],[title],[data-hint],[data-info],a[href*='/trade/'],a[href*='/day/'],a[href*='/coin/'],a[href*='/trades?']";

/** Put on an element: `<button {...hover(() => <TipBox … />)}>`. The keyboard shows the box as well. */
export const hover = (body: () => ReactNode) => ({
  "data-own-tip": "",
  onMouseMove: (e: MouseEvent) => { if ((e.target as Element).closest(TIPS) === e.currentTarget) showTip({ of: e.currentTarget, body }); },
  onMouseLeave: (e: MouseEvent) => hideTip(e.currentTarget),
  onFocus: (e: FocusEvent) => {
    if (e.target !== e.currentTarget || !e.currentTarget.matches(":focus-visible")) return;
    const r = e.currentTarget.getBoundingClientRect();
    showTip({ of: e.currentTarget, body, at: { x: r.left + Math.min(r.width / 2, 120), y: r.bottom - 8 } });
  },
  onBlur: (e: FocusEvent) => hideTip(e.currentTarget),
});

/**
 * For a Recharts chart: `<Tooltip content={tipOf<Row>(r => <TipBox … />)} />`. The chart says which row the mouse is
 * on; the box is the same one as everywhere else.
 */
export const tipOf = <Row,>(body: (row: Row) => ReactNode) => <OfRow body={body as (row: unknown) => ReactNode} />;
/** The chart fills in `active` and `payload`. */
function OfRow({ active, payload, body }: { active?: boolean; payload?: { payload?: unknown }[]; body: (row: unknown) => ReactNode }) {
  const row = active ? payload?.[0]?.payload : undefined;
  return row === undefined ? null : <On row={row} body={() => body(row)} />;
}
function On({ row, body }: { row: unknown; body: () => ReactNode }) {
  useEffect(() => { showTip({ of: row, body }); return () => hideTip(row); }, [row]); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}
/** The band or line under the mouse in a Recharts chart. */
export const CURSOR = { fill: "hsl(var(--muted))", fillOpacity: 0.6, stroke: "hsl(var(--muted-foreground))", strokeOpacity: 0.4 };

export function FollowTip() {
  const [tip, setTip] = useState<Tip | null>(null);
  const box = useRef<HTMLDivElement>(null), mouse = useRef({ x: 0, y: 0 }), place = useRef(() => {});
  const [page] = useLocation();

  place.current = () => {
    const b = box.current;
    if (!b) return;
    const { x, y } = tip?.at ?? mouse.current, w = b.offsetWidth, h = b.offsetHeight;
    b.style.left = `${Math.max(8, x + 14 + w > window.innerWidth - 8 ? x - 14 - w : x + 14)}px`;
    b.style.top = `${y + 18 + h > window.innerHeight - 8 ? Math.max(8, y - 12 - h) : y + 18}px`;
  };

  useEffect(() => {
    let waiting: Tip | null = null, shown: Tip | null = null, timer = 0;
    const clear = () => { window.clearTimeout(timer); waiting = null; if (shown) { shown = null; setTip(null); } };
    put = t => {
      if (shown?.of === t.of) return;
      if (waiting?.of === t.of) { waiting = t; return; }
      clear();
      waiting = t;
      timer = window.setTimeout(() => { shown = waiting; waiting = null; setTip(shown); }, HOVER_DELAY);
    };
    drop = of => { if (of === undefined || shown?.of === of || waiting?.of === of) clear(); };
    const move = (e: PointerEvent) => {
      mouse.current = { x: e.clientX, y: e.clientY };
      // What it was about can be gone after a click.
      const of = shown?.of;
      if (of instanceof Element && !of.isConnected) clear(); else if (shown) place.current();
    };
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") clear(); };
    // A tap, or a page that slides under a resting mouse, says where it is without any move.
    const here = (e: PointerEvent) => { mouse.current = { x: e.clientX, y: e.clientY }; };
    let finger = false, read: { on: Element; x: number } | null = null;
    const press = (e: PointerEvent) => { finger = e.pointerType === "touch"; here(e); clear(); };
    // A finger on a chart reads first: only a second tap on the same place does what a click does.
    const first = (e: globalThis.MouseEvent) => {
      const t = e.target as Element, on = finger && !t.closest("button, a") ? t.closest(".recharts-wrapper") : null;
      if (!on || (read?.on === on && Math.abs(read.x - e.clientX) <= 24)) { read = null; return; }
      read = { on, x: e.clientX };
      e.stopPropagation();
    };
    window.addEventListener("pointermove", move, { passive: true, capture: true });
    window.addEventListener("pointerover", here, { passive: true, capture: true });
    window.addEventListener("pointerdown", press, true);
    window.addEventListener("click", first, true);
    window.addEventListener("scroll", clear, { passive: true, capture: true });
    window.addEventListener("keydown", key);
    return () => {
      clear(); put = () => {}; drop = () => {};
      window.removeEventListener("pointermove", move, true); window.removeEventListener("pointerover", here, true);
      window.removeEventListener("pointerdown", press, true); window.removeEventListener("click", first, true);
      window.removeEventListener("scroll", clear, true); window.removeEventListener("keydown", key);
    };
  }, []);
  useEffect(() => () => hideTip(), [page]);

  const body = useMemo(() => tip?.body(), [tip]);
  // Trades that arrive while it is open make it taller.
  useLayoutEffect(() => {
    place.current();
    if (!box.current) return;
    const grows = new ResizeObserver(() => place.current());
    grows.observe(box.current);
    return () => grows.disconnect();
  }, [tip]);
  if (!tip) return null;
  return (
    <div ref={box} role="tooltip" className="pointer-events-none fixed z-[70] w-max min-w-24 max-w-[22rem] rounded-lg border border-border bg-popover px-3 py-2 text-start text-xs leading-relaxed text-popover-foreground shadow-xl animate-in fade-in-0 duration-100 motion-reduce:animate-none">
      {body}
    </div>
  );
}
