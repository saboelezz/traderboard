import { Fragment, useMemo, useState, type CSSProperties, type ReactNode } from "react";
import { ChevronRight } from "lucide-react";
import { CoinLogo } from "@/components/CoinLogo";
import { hover } from "@/components/FollowTip";
import { tipFor } from "@/components/Interactive";
import { Ltr, Money, pct } from "@/components/MoneyBoard";
import { HowTip, Inside, TipBox } from "@/components/Tips";
import { DIM_TITLES } from "@/lib/dim-names";
import { sums, type Dim, type Keys } from "@/lib/explore";
import { COLS, OTHERS, acrossOf, group, measureOf, ordered, rowsOf, type ColId, type Layout, type Order, type ReportTrade, type Row, type Unit } from "@/lib/report";
import { say, spanText } from "@/lib/say";
import { openSource } from "@/lib/source-view";
import { adds } from "@/lib/adds";
import { cards, fold, isPhone } from "@/lib/cards";
import { cn } from "@/lib/utils";

const whole = (n: number) => Math.round(n).toLocaleString("en-US");
export function Value({ unit, v, className }: { unit: Unit; v: number | null; className?: string }) {
  if (v == null) return <span className={cn("text-muted-foreground", className)}>–</span>;
  if (unit === "money") return <Money v={v} className={className} />;
  if (unit === "time") return <span className={className}>{spanText(v)}</span>;
  return <Ltr className={className}>{unit === "pct" ? pct(v) : unit === "ratio" ? v.toFixed(2) : whole(v)}</Ltr>;
}

/** What a table shows, worked out once for the screen and once for the files. */
function useTable(layout: Layout, trades: ReportTrade[], keys: Keys, order: Order, nameOf: NameOf, chosen: ReportTrade[]) {
  return useMemo(() => tableOf(layout, trades, keys, order, nameOf, chosen), [layout, trades, keys, order, nameOf, chosen]);
}
export const LAST_COL = 999;
/** `short` is for headings: "Nov 15 – Nov 21", without the year. */
export type NameOf = (d: Dim, key: string, short?: boolean) => string;
/** `part` says which column a trade is in, when they are split by something. */
export interface Table { heads: { key: string; name: string; full: string; col: ColId }[]; part: ((t: ReportTrade) => string) | null; rows: Row[]; under: (r: Row) => Row[]; total: (number | null)[] }
export function tableOf(layout: Layout, trades: ReportTrade[], keys: Keys, order: Order, nameOf: NameOf, chosen = trades): Table {
  const across = layout.across ? acrossOf(trades, layout.across, keys) : null, cols = across ? [layout.cols[0]] : layout.cols;
  // Split by something, a table shows one number for each part, and then for all of them.
  const heads = across ? [...across.heads.map(k => { const other = k === OTHERS ? (layout.across === "time" ? say("Earlier") : say("Others")) : null; return { key: k, name: other ?? nameOf(layout.across!, k, true), full: other ?? nameOf(layout.across!, k), col: cols[0] }; }), { key: "", name: say("Total"), full: say("Total"), col: cols[0] }]
    : cols.map(c => ({ key: c, name: say(COLS[c].name), full: say(COLS[c].name), col: c }));
  const filled = (rows: Row[]): Row[] => (!across ? rows : rows.map(r => { const by = group(r.trades, across.of); return { ...r, values: [...across.heads.map(k => { const ts = by.get(k); return ts ? COLS[cols[0]].of(ts) : null; }), r.values[0]] }; }));
  const by = { ...order, col: Math.min(order.col, heads.length - 1) }; // LAST_COL is the last one, whichever that is
  const sorted = (rows: Row[], d: Dim) => ordered(filled(rows), by, k => nameOf(d, k), d === "time");
  const [all] = filled([{ key: "", trades: chosen, values: cols.map(c => COLS[c === "running" ? "net" : c].of(chosen)) }]);
  return { heads, part: across?.of ?? null, rows: sorted(rowsOf(trades, layout.rows, cols, keys), layout.rows), under: r => (layout.then ? sorted(rowsOf(r.trades, layout.then, cols, keys), layout.then) : []), total: all.values };
}

/**
 * A table like a pivot table: a heading sorts, the arrow opens a row, the name filters the whole page,
 * and a number shows where it comes from.
 */
export function ReportTable({ title, layout, trades, chosen, keys, order, onOrder, open, onOpen, picked, onPick, onPickIn, nameOf, dates, right, folds }: {
  /** Starts closed on a phone. */ folds?: boolean; title: string; layout: Layout; trades: ReportTrade[]; chosen: ReportTrade[]; keys: Keys; order: Order; onOrder: (o: Order) => void;
  open: ReadonlySet<string>; onOpen: (keys: string[], on: boolean) => void; picked: string[] | undefined; onPick: (key: string, more: boolean) => void; onPickIn: (key: string, under: string) => void;
  nameOf: NameOf; dates: { from: string; to: string }; right?: ReactNode;
}) {
  const [most, setMost] = useState(() => (isPhone() ? 7 : 12));
  const table = useTable(layout, trades, keys, order, nameOf, chosen);
  const { heads, rows, total, part } = table, sortCol = Math.min(order.col, heads.length - 1), shown = rows.slice(0, most), allOpen = shown.length > 0 && shown.every(r => open.has(r.key));
  /** Bars behind the result, against the largest row, so big and small show before any number is read. */
  const barAt = heads.findIndex(h => h.col === "net" && !layout.across), top = barAt < 0 ? 0 : Math.max(...rows.map(r => Math.abs(r.values[barAt] ?? 0)));

  const head = (name: string, col: number, end: boolean) => (
    <th key={col} scope="col" className={cn("px-2.5 py-2 align-bottom font-medium", end && layout.across ? "min-w-20 max-w-28" : "whitespace-nowrap", end ? "text-end" : "text-start")} aria-sort={sortCol === col ? (order.up ? "ascending" : "descending") : "none"}>
      <button type="button" title={say("Sort")} onClick={() => onOrder({ col, up: sortCol === col ? !order.up : false })} className={cn("hover:text-foreground", sortCol === col && "text-foreground")}>{name}{sortCol === col ? (order.up ? " ↑" : " ↓") : ""}</button>
    </th>
  );
  const cells = (r: { trades: ReportTrade[]; values: (number | null)[] }, name: string, strong: boolean, bar: boolean) => heads.map((h, i) => {
    // Split across, a number counts only the trades of its own column.
    const of = (x: typeof h) => (part && x.key ? r.trades.filter(t => part(t) === x.key) : r.trades), about = (x: typeof h) => (part && x.key ? `${name} · ${x.full}` : name);
    const v = r.values[i], m = measureOf(h.col), unit = COLS[h.col].unit;
    const body = <Value unit={unit} v={v} />;
    const style = bar && i === barAt && top && v ? { "--w": `${(Math.abs(v) / top) * 100}%` } as CSSProperties : undefined;
    return (
      <td key={h.key || i} className={cn("relative whitespace-nowrap px-2.5 py-1.5 text-end", i === barAt && "card-net", strong && "font-semibold")}>
        {style && <span aria-hidden style={style} className={cn("absolute max-md:top-auto max-md:bottom-0 max-md:h-[3px] inset-y-1 end-1 w-[calc(var(--w)-0.5rem)] min-w-0.5 rounded-sm transition-[width] duration-300", v! > 0 ? "bg-emerald-500/20 max-md:bg-emerald-500/70" : "bg-red-500/20 max-md:bg-red-500/70")} />}
        <span className="relative">{m && v != null ? (
          <button type="button" className="src" aria-haspopup="dialog" {...hover(() => <HowTip name={say(COLS[h.col].name)} about={about(h)} m={m} trades={of(h)} hint={say("Click to look closer")} />)}
            onClick={() => openSource({ name: say(COLS[h.col].name), about: about(h), measure: m, ...dates, where: { ids: of(h).map(t => t.id) } })}>{body}</button>
        ) : v != null ? <span {...hover(() => <TipBox title={say(COLS[h.col].name)} sub={about(h)} lines={[{ name: say(COLS[h.col].name), value: body, strong: true }]}><Inside trades={r.trades} /></TipBox>)}>{body}</span> : body}</span>
      </td>
    );
  });
  const label = (d: Dim, key: string) => <>{d === "coin" && <CoinLogo symbol={key} size={16} />}<bdi>{nameOf(d, key)}</bdi></>;

  return (
    <section ref={folds ? fold : undefined} aria-label={title} className={cn(folds && "fold", "rounded-xl border border-border bg-card p-3")}>
      <div className="mb-1 flex min-h-7 flex-wrap items-center gap-2">
        <h3 className="text-sm font-semibold">{title}</h3>
        <span className="ms-auto flex items-center gap-2">{right}
          {layout.then && rows.length > 0 && <button type="button" onClick={() => onOpen(shown.map(r => r.key), !allOpen)} className="text-xs font-medium text-primary hover:underline">{allOpen ? say("Close all rows") : say("Open all rows")}</button>}
        </span>
      </div>
      <div className="overflow-x-auto">
        <table ref={layout.across ? undefined : cards} className={cn("w-full text-sm", !layout.across && "cards [--per:5]")}>
          <thead className="border-b border-border text-xs text-muted-foreground"><tr>{head(say(DIM_TITLES[layout.rows]), -1, false)}{heads.map((h, i) => head(h.name, i, true))}</tr></thead>
          <tbody>
            {shown.map(r => {
              const name = nameOf(layout.rows, r.key), on = picked?.includes(r.key), isOpen = !!layout.then && open.has(r.key);
              return (
                <Fragment key={r.key}>
                  <tr className={cn("max-md:relative border-b border-border/50 transition-opacity duration-300", on && "bg-primary/10", picked?.length && !on && "opacity-45")}>
                    <td className="px-1 py-1 max-md:min-w-36">
                      <span className="flex items-center gap-0.5">
                        {layout.then && <button type="button" aria-expanded={isOpen} aria-label={isOpen ? say("Close {name}", { name }) : say("Open {name}", { name })} onClick={() => onOpen([r.key], !isOpen)} className="rounded p-1 text-muted-foreground hover:bg-primary/10 hover:text-primary"><ChevronRight className={cn("h-3.5 w-3.5 transition-transform duration-200", isOpen ? "rotate-90" : "rtl:rotate-180")} /></button>}
                        <button type="button" aria-pressed={!!on} onClick={e => onPick(r.key, adds(e))} {...tipFor(name, sums(r.trades), on ? say("Click again to clear") : say("Click to filter. Hold Ctrl to add."), () => <Inside trades={r.trades} skip={[layout.rows]} />, chosen.length)}
                          className="flex items-center gap-1.5 rounded px-1.5 py-0.5 text-start font-medium leading-tight hover:bg-primary/10 hover:text-primary">{label(layout.rows, r.key)}</button>
                      </span>
                    </td>
                    {cells(r, name, false, true)}
                  </tr>
                  {isOpen && table.under(r).map(u => (
                    <tr key={u.key} className="border-b border-border/30 bg-muted/30 text-xs">
                      <td className="py-1 pe-2 ps-9"><button type="button" onClick={() => onPickIn(r.key, u.key)} {...tipFor(`${name} · ${nameOf(layout.then!, u.key)}`, sums(u.trades), say("Click to see only these"), () => <Inside trades={u.trades} skip={[layout.rows, layout.then!]} />, r.trades.length)} className="flex items-center gap-1.5 rounded px-1.5 py-0.5 text-start text-muted-foreground hover:bg-primary/10 hover:text-primary">{label(layout.then!, u.key)}</button></td>{cells(u, `${name} · ${nameOf(layout.then!, u.key)}`, false, false)}
                    </tr>
                  ))}
                </Fragment>
              );
            })}
          </tbody>
          <tfoot><tr className="border-t border-border bg-muted/40"><td className="px-2.5 py-2 font-semibold">{say("Total")}</td>{cells({ trades: chosen, values: total }, say("Total"), true, false)}</tr></tfoot>
        </table>
      </div>
      {rows.length > most && <button type="button" onClick={() => setMost(most + 40)} className="mt-2 text-sm font-medium text-primary hover:underline">{say("Show more")}</button>}
    </section>
  );
}
