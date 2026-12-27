import { useSyncExternalStore } from "react";
import { inExample } from "@/lib/example";

/**
 * Two ways to look at the whole site, over the same numbers. Lite: a short menu and six pages in plain words (src/lite).
 * Advanced: every page with everything in it. Everyone chooses once, before the first page, and changes it in Settings only.
 * The choice is kept on this device and saved to the account (components/layout/ViewSwitch.tsx); the example account has one of its own.
 */
export const VIEWS = ["lite", "advanced"] as const;
export type View = (typeof VIEWS)[number];
const KEY = inExample ? "tb_view_example" : "tb_view";

const read = (): View | null => { try { return VIEWS.find(v => v === localStorage.getItem(KEY)) ?? null; } catch { return null; } };
/** Null: this device does not know yet. */
let view: View | null = read();
const watchers = new Set<() => void>();
const watch = (f: () => void) => { watchers.add(f); return () => { watchers.delete(f); }; };

export const useView = () => useSyncExternalStore(watch, () => view);
export function showView(v: View): void {
  if (v === view) return;
  view = v;
  try { localStorage.setItem(KEY, v); } catch { /* private mode */ }
  watchers.forEach(f => f());
}

const FULL_ONLY = ["/trends", "/reports", "/positions", "/strategies", "/review", "/risk", "/backtest", "/payments", "/cash-flow", "/expenses", "/fundamentals"];
/** What a link to Trades may ask for without needing the full list. */
const PLAIN = ["from", "to", "range", "add"];
/** Pages that only Advanced has. A link still opens them from Lite; so does one to Trades that asks for certain trades. */
export const fullOnly = (path: string, search: string): boolean =>
  FULL_ONLY.includes(path) || (path === "/trades" && [...new URLSearchParams(search).keys()].some(k => !PLAIN.includes(k)));
