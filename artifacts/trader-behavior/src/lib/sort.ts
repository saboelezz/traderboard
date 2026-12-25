/** Sorting a list by one of its columns. */
export type SortValue = string | number | null | undefined;
export interface Sort<K extends string = string> { key: K; down: boolean }

const names = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });
const empty = (v: SortValue) => v == null || v === "" || Number.isNaN(v);

/** A sorted copy. Rows with nothing in the column come last, whichever way it is sorted; equal rows keep their order. */
export function sorted<T>(rows: readonly T[], of: (row: T) => SortValue, down: boolean): T[] {
  return rows.map(row => ({ row, v: of(row) })).sort((a, b) => {
    const none = Number(empty(a.v)) - Number(empty(b.v));
    if (none || empty(a.v)) return none;
    const by = typeof a.v === "number" && typeof b.v === "number" ? a.v - b.v : names.compare(String(a.v), String(b.v));
    return down ? -by : by;
  }).map(x => x.row);
}
