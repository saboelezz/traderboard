import { useSyncExternalStore } from "react";
/**
 * How the dashboard's overview is laid out, and how big the text of the whole site is, both kept on this device.
 * The overview draws its periods differently in each view: beside their trades on one screen, as five cards, or one at a time.
 */
export const DENSITIES = ["compact", "standard", "comfortable"] as const;
export type Density = (typeof DENSITIES)[number];
export const TEXT_SIZES = [14, 15, 16, 17, 18, 20];
const NORMAL = 16;

const watchers = new Set<() => void>();
const changed = () => watchers.forEach(f => f());
const watch = (f: () => void) => { watchers.add(f); return () => { watchers.delete(f); }; };
const read = (k: string) => { try { return localStorage.getItem(k); } catch { return null; /* private mode */ } };
const write = (k: string, v: string | null) => { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch { /* private mode */ } };

let density: Density = DENSITIES.find(d => d === read("tb_density")) ?? "standard";
let size = TEXT_SIZES.find(s => String(s) === read("tb_text_size")) ?? NORMAL;

function apply() {
  const el = document.documentElement;
  el.style.fontSize = size === NORMAL ? "" : `${size}px`;
}
export function setDensity(d: Density) { density = d; write("tb_density", d === "standard" ? null : d); apply(); changed(); }
export function setTextSize(s: number) { size = s; write("tb_text_size", s === NORMAL ? null : String(s)); apply(); changed(); }
export const useDensity = () => useSyncExternalStore(watch, () => density);
export const useTextSize = () => useSyncExternalStore(watch, () => size);

// Apply as soon as the site loads.
if (typeof document !== "undefined") apply();
