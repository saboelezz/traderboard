import type { CSSProperties } from "react";
import { LEAST } from "@/lib/currency";

/** The colour of a result on a calendar. The root lets small results show beside one very big day. */
export function heat(net: number, most: number): { className: string; style: CSSProperties } | null {
  if (Math.abs(net) < LEAST) return null;
  return { className: net > 0 ? "heat-up" : "heat-down", style: { "--heat": Math.min(1, Math.sqrt(Math.abs(net) / (most || 1))).toFixed(3) } as CSSProperties };
}
export const most = (nets: number[]) => nets.reduce((a, n) => Math.max(a, Math.abs(n)), 0);
