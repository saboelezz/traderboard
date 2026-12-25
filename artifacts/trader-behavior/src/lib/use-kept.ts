import { useCallback, useState } from "react";

/** A choice on a page that is still there the next time: kept on this device. `read` gives null for what no longer makes sense. */
export function useKept<T>(store: string, start: T, read: (kept: unknown) => T | null): [T, (next: T | ((now: T) => T)) => void] {
  const [value, setValue] = useState<T>(() => { try { return read(JSON.parse(localStorage.getItem(store) ?? "null")) ?? start; } catch { return start; } });
  const keep = useCallback((next: T | ((now: T) => T)) => setValue(now => {
    const v = typeof next === "function" ? (next as (now: T) => T)(now) : next;
    try { localStorage.setItem(store, JSON.stringify(v)); } catch { /* private mode */ }
    return v;
  }), [store]);
  return [value, keep];
}
/** For useKept: some of these names, or one of them. */
export const someOf = (x: unknown): string[] | null => (Array.isArray(x) && x.every(k => typeof k === "string") ? (x as string[]) : null);
export const oneOf = <T extends string>(names: readonly T[]) => (x: unknown): T | null => (names.includes(x as T) ? (x as T) : null);
