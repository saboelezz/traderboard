import { useState } from "react";
import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react";
import { amt } from "@/lib/currency";
import { digits, sizeText } from "@/lib/forex";
import type { Sort } from "@/lib/sort";
import { say, when } from "@/lib/say";
import { cn } from "@/lib/utils";

/** Remembers how a list was sorted last, under `store`. */
export function useSort<K extends string>(store: string, keys: readonly K[], first: Sort<K>) {
  const [sort, set] = useState<Sort<K>>(() => {
    const [key, dir] = (localStorage.getItem(store) ?? "").split(".");
    return keys.includes(key as K) ? { key: key as K, down: dir !== "up" } : first;
  });
  const pick = (s: Sort<K>) => { set(s); localStorage.setItem(store, `${s.key}.${s.down ? "down" : "up"}`); };
  return [sort, pick] as const;
}

/** A column's heading that sorts the list. Numbers start with the largest, names (`names`) with A. */
export function SortButton<K extends string>({ id, label, sort, onSort, names }: { id: K; label: string; sort: Sort<K>; onSort: (s: Sort<K>) => void; names?: boolean }) {
  const on = sort.key === id, Arrow = !on ? ArrowUpDown : sort.down ? ArrowDown : ArrowUp;
  return (
    <button type="button" title={say("Sort by this column")} onClick={() => onSort({ key: id, down: on ? !sort.down : !names })}
      className={cn("group/s inline-flex items-center gap-0.5 whitespace-nowrap hover:text-foreground", on && "font-semibold text-foreground")}>
      {label}<Arrow aria-hidden className={cn("h-3 w-3 shrink-0", on ? "text-primary" : "opacity-30 group-hover/s:opacity-100")} />
    </button>
  );
}
export const ariaSort = (sort: Sort, ...ids: string[]) => (ids.includes(sort.key) ? (sort.down ? "descending" : "ascending") : "none") as "descending" | "ascending" | "none";

/** On a phone a trade is one line: the coin, this, and the result. A tap opens the trade itself, with everything else. The last cell of its row. */
export const tradeSub = (side: string, at: string) => <>{side} · <bdi>{when(at, { month: "short", day: "numeric", year: new Date(at).getFullYear() === new Date().getFullYear() ? undefined : "numeric" })}</bdi></>;
export const TradeSub = ({ side, at }: { side: string; at: string }) => <td className="card-sub md:hidden">{tradeSub(side, at)}</td>;

/** What a trade was worth when it opened comes first; the side, leverage and number of coins stand small under it, or beside it on one line. */
export function AmountSide({ value, side, leverage = 1, size, lots, coin, line }: { value: number; side: string; leverage?: number | null; size?: number; lots?: number | null; coin?: string; line?: boolean }) {
  const more = <>{side}{(leverage ?? 1) > 1 && <> <bdi dir="ltr">{digits(leverage!)}x</bdi></>}{!line && size != null && <> · <bdi dir="ltr">{sizeText(size, lots, coin)}</bdi></>}</>;
  return (
    <span className="whitespace-nowrap">
      <bdi dir="ltr" className="font-semibold tabular-nums">{amt(value)}</bdi>
      {line ? <span className="ms-1.5 text-[11px] text-muted-foreground">{more}</span> : <span className="block text-[11px] leading-4 text-muted-foreground">{more}</span>}
    </span>
  );
}
