import { Fragment, type CSSProperties, type ReactNode } from "react";
import { ArrowDown, ArrowUp, BarChart3, ChevronDown, ChevronRight, ChevronsDownUp, ChevronsUpDown, Download } from "lucide-react";
import { Link } from "wouter";
import { hover } from "@/components/FollowTip";
import { Info } from "@/components/Info";
import { useNewestInView } from "@/components/SpanPicker";
import { TipBox } from "@/components/Tips";
import { LEAST, LOSS, amtWhole, numberStyle, tinted } from "@/lib/currency";
import type { Term } from "@/lib/glossary";
import type { Unit } from "@/lib/report";
import { percent, say, spanText } from "@/lib/say";
import { periodHead, periodName, type Period, type Step } from "@/lib/span";
import { someOf, useKept } from "@/lib/use-kept";
import { cn } from "@/lib/utils";

/**
 * The table of a statement: one column for each period and one for all of them, with rows that open into what they are made of.
 * Profit & Loss (pages/PnlBreakdown.tsx) and Cash Flow (pages/CashFlow.tsx) are both drawn here, so they look and work the same.
 * Everything is in the one table: what a line is made of under it, its bars in a row of their own, and how it changed under its amount.
 */
export interface Row<C> {
  key: string;
  label: string;
  /** How the label looks, when that is more than its words. */
  look?: ReactNode;
  /** Its name away from the line above it: in the panel a click opens and in the downloaded file. */
  name?: string;
  cell: (c: C) => ReactNode;
  /** Money made or lost, or null for an empty period. Rows with one can be heat coloured. */
  amount?: (c: C) => number | null;
  /** Any other number, for the chart and the downloaded file. */
  value?: (c: C) => number | null;
  strong?: boolean;
  /** The first row of a part of the statement: a stronger line stands above it. */
  part?: boolean;
  /** Adds up the periods, so how it changed is the period itself. */
  running?: boolean;
  /** Has no numbers of its own: it only opens into others. */
  group?: boolean;
  /** Said when the pointer is on its name. */
  tip?: string;
  /** Indented without being a part of another row. */
  sub?: boolean;
  /** The row this one is a part of; it shows when that row is open. */
  of?: string;
  /** The line it says more about: its number of trades, average or share. */
  under?: string;
  unit?: Unit;
  term?: Term;
  /** The column adds up on screen, so its amounts are not shortened. */
  whole?: boolean;
  /** Opens into single trades: only when it is asked for itself, never with all the other rows. */
  lazy?: boolean;
}

export const money = (n: number) => tinted(n);
export const wholeMoney = (n: number) => (n < 0 ? LOSS : "") + amtWhole(Math.abs(n));
export const tone = (n: number | null | undefined) => (n == null || Math.abs(n) < LEAST ? "" : n > 0 ? "text-green-600 dark:text-green-400" : "text-red-600 dark:text-red-400");
export const Ltr = ({ children, className }: { children: ReactNode; className?: string }) => <bdi dir="ltr" className={cn("tabular-nums", className)}>{children}</bdi>;
export const Dash = () => <span className="text-muted-foreground">-</span>;
/** A number that is not money made or lost, in its own unit. */
export const plainText = (unit: Unit, v: number, whole?: boolean) =>
  unit === "money" ? (whole ? wholeMoney : money)(v) : unit === "pct" ? percent(Math.round(Math.abs(v) * 100)) : unit === "ratio" ? v.toFixed(2) : unit === "time" ? spanText(v) : v.toLocaleString("en-US");
/** So many parts stand under a line, the biggest amounts first, before the others share one. */
export const FIRST = 5;
export const toggled = (list: string[], k: string) => (list.includes(k) ? list.filter(x => x !== k) : [...list, k]);
/** The rows without some of them, and without what those are made of. */
export function leaveOut<R extends { key: string; of?: string }>(rows: R[], keys: string[]): R[] {
  const at = new Map(rows.map(r => [r.key, r])), out = (r: R | undefined): boolean => !!r && (keys.includes(r.key) || out(at.get(r.of ?? "")));
  return rows.filter(r => !out(r));
}
export const opens = <C,>(key: string, of: string, label: string): Row<C> => ({ key, of, label, group: true, cell: () => null });

/** The table as a file for a spreadsheet, with plain numbers in the currency on screen. */
export function saveStatement<C extends Period>(file: string, columns: C[], rows: Row<C>[], total: string) {
  const text = (s: string) => `"${s.replace(/^[=+\-@]/, "'$&").replace(/"/g, '""')}"`;
  const shown = (r: Row<C>, v: number | null) => (v == null ? "" : r.unit === "time" ? text(spanText(v)) : String(Number(v.toFixed(8))));
  const lines = [
    ["", ...columns.map(c => (c.month === "total" ? total : `${c.from} – ${c.to}`))].map(text).join(","),
    ...rows.filter(r => !r.group).map(r => [text(r.of ? r.name ?? r.label : r.label), ...columns.map(c => shown(r, r.amount ? r.amount(c) : r.value?.(c) ?? null))].join(",")),
  ];
  const url = URL.createObjectURL(new Blob(["\ufeff" + lines.join("\r\n")], { type: "text/csv" }));
  const a = document.createElement("a");
  a.href = url; a.download = `${file}.csv`; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const INDENT = ["ps-3", "ps-7", "ps-11", "ps-[3.75rem]", "ps-[4.75rem]"];
const ended = (c: Period | undefined): boolean => !!c && c.month !== "total" && !c.partial && !c.cut;
/** The change in percent of the size of the number before; 0 where there is nothing to say. */
const changed = (now: number | null, before: number | null) => (now == null || before == null || Math.abs(before) < LEAST ? 0 : Math.round(((now - before) / Math.abs(before)) * 100));
/** How much more or less than the period before, against the size of that one. Green is better and red is worse, only where the line is money made or lost. */
function Change({ now, before, gain, hot, name, write }: { now: number | null; before: number | null; gain: boolean; /** On a heat color, where only the ink of the cell is easy to read. */ hot: boolean; name: string; write: (n: number) => string }) {
  const part = Math.abs(changed(now, before));
  if (!part || now == null || before == null) return <span className="block h-3.5" />;
  const d = now - before, Arrow = d > 0 ? ArrowUp : ArrowDown;
  return (
    <span {...hover(() => <TipBox title={say("Compared with {name}", { name })} lines={[{ name: say("Then"), value: <Ltr className={gain ? tone(before) : undefined}>{write(before)}</Ltr> }, { name: say("Now"), value: <Ltr className={gain ? tone(now) : undefined}>{write(now)}</Ltr> }, { name: gain ? (d > 0 ? say("Better by") : say("Worse by")) : d > 0 ? say("More by") : say("Less by"), value: <Ltr>{write(Math.abs(d))}</Ltr>, strong: true }]} />)}
      className={cn("flex h-3.5 items-center justify-end text-[10px] font-normal", !hot && (gain ? tone(d) : "text-muted-foreground"))}>
      <Arrow className="h-2.5 w-2.5" aria-label={gain ? (d > 0 ? say("Better") : say("Worse")) : d > 0 ? say("More") : say("Less")} /><Ltr>{part > 999 ? ">999%" : percent(part)}</Ltr>
    </span>
  );
}

/** A line as bars, one in the column of each period. The amounts stand right above them. */
function Bars<C extends Period>({ r, columns, sticky }: { r: Row<C>; columns: C[]; sticky: string }) {
  const of = (c: C) => (c.month === "total" ? 0 : (r.amount ?? r.value)!(c) ?? 0), up = Math.max(0, ...columns.map(of)), down = Math.max(0, ...columns.map(c => -of(c))), all = up + down || 1, zero = (up / all) * 100;
  return (
    <tr aria-hidden data-bars={r.key}>
      <td className={sticky} />
      {columns.map(c => {
        const v = of(c), size = (Math.abs(v) / all) * 100;
        return (
          <td key={c.month} className={cn("p-0", c.month === "total" && "sticky end-0 z-10 border-s border-border bg-muted")}>
            {c.month !== "total" && (
              <div className="relative my-1.5 h-14">
                <span className="absolute inset-x-0 h-px bg-border" style={{ top: `${zero}%` }} />
                {v !== 0 && <span className="absolute end-3 w-9 rounded-[3px]" style={{ height: `max(2px, ${size}%)`, top: `${v > 0 ? zero - size : zero}%`, background: !r.amount ? "var(--series-2)" : v > 0 ? "var(--up-500)" : "var(--down-500)" }} />}
              </div>
            )}
          </td>
        );
      })}
    </tr>
  );
}

export default function StatementTable<C extends Period, R extends Row<C>>({ columns, by, rows, open, setOpen, heat, change, onSave, headLink, headTitle, total, wrap }: {
  columns: C[]; by: Step; rows: R[]; open: Set<string>; setOpen: (next: (now: string[]) => string[]) => void; heat: boolean; /** Say under the main lines how they changed. */ change: boolean;
  onSave: () => void; headLink: (c: C) => string; headTitle: string; /** The last column's name. */ total: string;
  /** Makes a number open what is behind it. */
  wrap?: (r: R, c: C, shown: ReactNode) => ReactNode;
}) {
  const [bars, setBars] = useKept<string[]>("tb_statement_bars", [], someOf);
  const box = useNewestInView(columns), at = new Map(rows.map(r => [r.key, r]));
  const openable = [...new Set(rows.flatMap(r => r.of ?? []))].filter(k => at.has(k)), holds = new Set([...openable, ...rows.flatMap(r => (r.lazy ? r.key : []))]);
  /** A row shows when every row it is a part of is open. */
  const shows = (r: Row<C>): boolean => !r.of || (open.has(r.of) && at.has(r.of) && shows(at.get(r.of)!));
  const depth = (r: Row<C>): number => (r.of && at.has(r.of) ? 1 + depth(at.get(r.of)!) : r.sub ? 1 : 0);
  const anyOpen = openable.some(k => open.has(k)), allOpen = openable.every(k => open.has(k));

  /** Each row is coloured against its own largest period, so small fees show their pattern as well as big losses do. */
  const heatOf = (r: Row<C>) => {
    if (!heat || !r.amount) return () => undefined;
    const top = Math.max(...columns.filter(c => c.month !== "total").map(c => Math.abs(r.amount!(c) ?? 0)));
    return (c: C): { className: string; style: CSSProperties; text: string } | undefined => {
      const v = c.month === "total" ? null : r.amount!(c);
      if (v == null || Math.abs(v) < LEAST) return undefined;
      // What a line is made of stays paler than the line.
      return { className: v > 0 ? "heat-up" : "heat-down", style: { "--heat": (Math.abs(v) / top) * (r.of ? 0.45 : 1) } as CSSProperties, text: (r.whole ? wholeMoney : money)(v) };
    };
  };
  /** One period alone makes no bars. */
  const canDraw = (r: Row<C>) => { const f = r.amount ?? r.value; return !!f && columns.filter(c => c.month !== "total" && f(c)).length > 1; };
  /** The ways to open a line that are closed stand side by side, so a line that can be split many ways stays short. */
  const seen = rows.filter(shows), closed = (r: R) => !!r.group && !!r.of && holds.has(r.key) && !open.has(r.key), beside = (r: R) => seen.filter(x => x.of === r.of && closed(x));
  const about = (r: R) => (r.tip ? hover(() => <TipBox title={r.label}><p className="max-w-64 text-muted-foreground">{r.tip}</p></TipBox>) : {});
  const sticky = "sticky start-0 z-10 bg-card", TOOL = "inline-flex items-center gap-1 rounded font-medium text-primary hover:underline";
  return (
      <div ref={box} className="overflow-x-auto rounded-xl border border-border bg-card">
        <table data-dense="" data-long={numberStyle() === "short" ? undefined : ""} className="w-full border-separate border-spacing-0 text-sm">
          <thead>
            <tr>
              <td className={cn(sticky, "min-w-[9rem] border-b border-border px-3 py-2 align-bottom sm:min-w-[17.5rem]")}>
                <span className="flex flex-wrap items-center gap-x-3.5 gap-y-1 text-[11px]">
                  {!allOpen && <button type="button" onClick={() => setOpen(l => [...new Set([...l, ...openable])])} title={say("Open all rows")} className={TOOL}><ChevronsUpDown className="h-3.5 w-3.5" />{say("Open all")}</button>}
                  {anyOpen && <button type="button" onClick={() => setOpen(() => [])} title={say("Close all rows")} className={TOOL}><ChevronsDownUp className="h-3.5 w-3.5" />{say("Close all")}</button>}
                  <button type="button" onClick={onSave} title={say("Download for a spreadsheet")} className={TOOL}><Download className="h-3.5 w-3.5" />{say("Download")}</button>
                </span>
              </td>
              {columns.map(c => {
                const isTotal = c.month === "total", h = isTotal ? null : periodHead(by, c);
                return (
                  <th key={c.month} className={cn("whitespace-nowrap border-b border-border px-3 py-2 text-end align-bottom font-medium", isTotal && "sticky end-0 z-10 border-s bg-muted")}>
                    {isTotal ? total : (
                      <Link href={headLink(c)} title={headTitle} className="hover:text-primary hover:underline">
                        <div>{h!.top}</div>
                        <div className="text-[11px] font-normal text-muted-foreground">{h!.sub || "\u00a0"}</div>
                      </Link>
                    )}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {seen.map(r => {
              if (closed(r)) {
                const list = beside(r);
                return list[0] === r && (
                  <tr key={`${r.of}-closed`} data-closed={r.of} className="text-[11px] text-muted-foreground">
                    <td colSpan={columns.length} className={cn("pb-1.5 pt-0.5", INDENT[Math.min(depth(r), 4)])}>
                      <span className="sticky start-7 inline-flex flex-wrap gap-x-4 gap-y-0.5 max-md:max-w-[calc(100vw-11rem)]">
                        {list.map(g => <button key={g.key} type="button" data-opens={g.key} aria-expanded={false} onClick={() => setOpen(o => toggled(o, g.key))} {...about(g)} className="inline-flex items-center gap-0.5 rounded hover:text-primary">{g.label}<ChevronRight className="h-3 w-3 rtl:rotate-180" /></button>)}
                      </span>
                    </td>
                    <td className="sticky end-0 z-10 border-s border-border bg-muted" />
                  </tr>
                );
              }
              const hot = heatOf(r), small = !!r.of, deep = depth(r), edge = !small && (r.part ? "border-t-2 border-border" : "border-t border-border/60");
              const drawable = canDraw(r), drawn = drawable && bars.includes(r.key), f = r.amount ?? r.value, compares = change && !small && !r.running && !!f && columns.some((c, i) => ended(c) && ended(columns[i - 1]) && changed(f(c), f(columns[i - 1])));
              const name = r.tip ? <span {...about(r)}>{r.look ?? r.label}</span> : r.look ?? r.label;
              return (
                <Fragment key={r.key}>
                <tr data-row={r.key} className={cn("group", r.strong && "font-semibold", small && "text-[11px] text-muted-foreground")}>
                  <td className={cn(sticky, edge, small ? "py-px max-md:py-1.5" : "py-1.5 max-md:py-2", "pe-7", INDENT[Math.min(deep, 4)], compares && "align-top", r.sub && !small && "text-muted-foreground", r.strong && "bg-muted")}>
                    <span className="inline-flex min-w-0 items-center gap-1">
                      {holds.has(r.key) && r.look ? (
                        <>
                          {name}
                          <button type="button" aria-expanded={open.has(r.key)} aria-label={say("Show what {name} is made of", { name: r.name ?? r.label })} onClick={() => setOpen(o => toggled(o, r.key))} className="rounded hover:text-primary">
                            <ChevronDown className={cn("h-3 w-3 transition-transform", !open.has(r.key) && "-rotate-90 rtl:rotate-90")} />
                          </button>
                        </>
                      ) : holds.has(r.key) ? (
                        <button type="button" aria-expanded={open.has(r.key)} onClick={() => setOpen(o => toggled(o, r.key))} className="inline-flex items-center gap-1 text-start hover:text-primary">
                          {name}<ChevronDown className={cn("h-3.5 w-3.5 shrink-0 text-muted-foreground transition-transform", !open.has(r.key) && "-rotate-90 rtl:rotate-90")} />
                        </button>
                      ) : name}
                      {r.term && <Info term={r.term} />}
                    </span>
                    {drawable && (
                      <button type="button" aria-pressed={drawn} onClick={() => setBars(l => toggled(l, r.key))} aria-label={say("Show {name} as bars", { name: r.name ?? r.label })} title={drawn ? say("Hide the bars") : say("Show as bars")}
                        className={cn("absolute end-1 top-1/2 -translate-y-1/2 rounded p-0.5 text-primary transition-opacity hover:bg-primary/10 focus-visible:opacity-100 group-hover:opacity-100", drawn ? "opacity-100" : "opacity-0 [@media(hover:none)]:opacity-50")}><BarChart3 className={small ? "h-3 w-3" : "h-3.5 w-3.5"} /></button>
                    )}
                  </td>
                  {columns.map((c, i) => {
                    const h = hot(c), shown = h ? <Ltr>{h.text}</Ltr> : r.cell(c);
                    return (
                      <td key={c.month} style={h?.style} className={cn("whitespace-nowrap px-3 text-end", small ? "py-px max-md:py-1.5" : "py-1.5 max-md:py-2", edge,
                        h ? h.className : cn(c.month === "total" && "sticky end-0 z-10 border-s border-border bg-muted", r.strong && "bg-muted"))}>
                        {wrap ? wrap(r, c, shown) : shown}
                        {compares && (ended(c) && ended(columns[i - 1]) ? <Change now={f(c)} before={f(columns[i - 1])} gain={!!r.amount} hot={!!h} name={periodName(by, columns[i - 1])} write={n => plainText(r.unit ?? (r.amount || r.whole ? "money" : "count"), n, r.whole)} /> : <span className="block h-3.5" />)}
                      </td>
                    );
                  })}
                </tr>
                {drawn && <Bars r={r} columns={columns} sticky={sticky} />}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
  );
}
