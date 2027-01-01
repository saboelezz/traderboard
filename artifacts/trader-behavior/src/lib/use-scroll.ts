import { useEffect, useLayoutEffect, useRef } from "react";
import { useLocation, useSearch } from "wouter";
import { entering, exampleKind } from "@/lib/example";

/**
 * Every page comes back at the height it was left at. A page opened with new dates or filters in its address starts at
 * the top. Kept until the browser tab closes, for each example on its own.
 */
interface Spot { y: number; search: string }
const STORE = `tb_scroll${exampleKind ?? ""}`;
const spots: Map<string, Spot> = (() => { try { return new Map(Object.entries(JSON.parse((entering ? null : sessionStorage.getItem(STORE)) ?? "{}"))) as Map<string, Spot>; } catch { return new Map(); } })();
const keep = () => { try { sessionStorage.setItem(STORE, JSON.stringify(Object.fromEntries(spots))); } catch { /* private mode */ } };
const USER = ["wheel", "touchstart", "pointerdown", "keydown"] as const;

export function useScrollMemory(): void {
  const [page] = useLocation(), search = useSearch(), here = useRef({ page, search, still: false });

  useEffect(() => {
    history.scrollRestoration = "manual";
    const scrolled = () => { const h = here.current; if (!h.still) spots.set(h.page, { y: Math.round(window.scrollY), search: h.search }); };
    window.addEventListener("scroll", scrolled, { passive: true });
    // A click may leave the page before the last scroll was told.
    window.addEventListener("click", scrolled, { capture: true, passive: true });
    window.addEventListener("pagehide", keep);
    return () => { window.removeEventListener("scroll", scrolled); window.removeEventListener("click", scrolled, true); window.removeEventListener("pagehide", keep); };
  }, []);

  useLayoutEffect(() => {
    const spot = spots.get(page), y = spot && (!search || search === spot.search) ? spot.y : 0;
    here.current = { page, search, still: y > 0 };
    if (window.location.hash) { here.current.still = false; return; }
    window.scrollTo(0, y);
    if (!y) { spots.set(page, { y: 0, search }); return; }
    // The page still has to load: it is put back as soon as it is long enough, unless the reader moves first.
    const again = () => window.scrollTo(0, y), grows = new ResizeObserver(again);
    const done = () => { here.current.still = false; grows.disconnect(); window.clearTimeout(timer); USER.forEach(e => window.removeEventListener(e, done, true)); };
    const timer = window.setTimeout(done, 3000);
    grows.observe(document.body);
    USER.forEach(e => window.addEventListener(e, done, { capture: true, passive: true }));
    return done;
  }, [page]); // eslint-disable-line react-hooks/exhaustive-deps
  // Changed on the page itself, such as another month of the calendar.
  useEffect(() => { here.current.search = search; const s = spots.get(page); if (s) s.search = search; }, [page, search]);
}
