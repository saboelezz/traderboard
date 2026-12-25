import { useCallback, useEffect, useState } from "react";

/** What was clicked on a page, with a way back. Kept until the browser tab closes, so coming back finds it as it was. */
export function useHistory<T extends object>(store: string, start: T, read: (kept: unknown) => T | null) {
  const [state, setState] = useState<{ now: T; past: T[] }>(() => {
    try { const v = read(JSON.parse(sessionStorage.getItem(store) ?? "null")); if (v) return { now: v, past: [] }; } catch { /* start fresh */ }
    return { now: start, past: [] };
  });
  useEffect(() => { try { sessionStorage.setItem(store, JSON.stringify(state.now)); } catch { /* private mode */ } }, [store, state.now]);
  const change = useCallback((f: (v: T) => Partial<T>) => setState(s => ({ now: { ...s.now, ...f(s.now) }, past: [...s.past, s.now].slice(-30) })), []);
  const undo = useCallback(() => setState(s => (s.past.length ? { now: s.past[s.past.length - 1], past: s.past.slice(0, -1) } : s)), []);
  return { view: state.now, change, undo, canUndo: state.past.length > 0 };
}
