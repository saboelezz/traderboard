import { useSyncExternalStore } from "react";
import type { Dim } from "./explore.ts";
import type { SourceSpec } from "./source.ts";

/** The number whose source is open beside the page, and what the customer chose to see there (Settings). */
export const PARTS = ["how", "made", "from", "trades"] as const;
export type Part = (typeof PARTS)[number];
export interface SourcePref {
  /** Numbers can be clicked. */
  on: boolean;
  /** A dotted line under numbers that can be clicked: always, or only under the mouse. */
  marks: "hover" | "always";
  parts: Record<Part, boolean>;
  /** What a number is split by first. */
  by: "auto" | Dim;
}
const USUAL: SourcePref = { on: true, marks: "hover", parts: { how: true, made: true, from: true, trades: true }, by: "auto" };
const STORE = "tb_source";

const watchers = new Set<() => void>();
const watch = (f: () => void) => { watchers.add(f); return () => { watchers.delete(f); }; };
const tell = () => watchers.forEach(f => f());

let pref: SourcePref = USUAL;
try { const p = JSON.parse(localStorage.getItem(STORE) ?? "null"); if (p && typeof p === "object") pref = { ...USUAL, ...p, parts: { ...USUAL.parts, ...p.parts } }; } catch { /* the usual */ }
const mark = () => { document.documentElement.dataset.numbers = pref.on ? pref.marks : "off"; };
mark();
export function setSourcePref(change: Partial<SourcePref>): void {
  pref = { ...pref, ...change };
  try { localStorage.setItem(STORE, JSON.stringify(pref)); } catch { /* private mode */ }
  if (!pref.on) open = null;
  mark(); tell();
}
export const useSourcePref = (): SourcePref => useSyncExternalStore(watch, () => pref);

let open: SourceSpec | null = null;
export function openSource(s: SourceSpec | null): void { open = s; tell(); }
export const useOpenSource = (): SourceSpec | null => useSyncExternalStore(watch, () => open);
