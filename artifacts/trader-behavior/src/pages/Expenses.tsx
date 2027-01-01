import { useRef, useState, type ClipboardEvent, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Check, Download, Pencil, Plus, Trash2, Upload, Wallet, X } from "lucide-react";
import { Panel, TD, TH } from "@/components/Panel";
import { StatementsHead } from "@/components/Statements";
import { SortButton, ariaSort, useSort } from "@/components/SortHead";
import { Ltr } from "@/components/StatementTable";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import { amt, dollars } from "@/lib/currency";
import { localDay } from "@/lib/dates";
import { A_MONTH, CATEGORIES, REPEATS, blank, draftOf, draftsFrom, isBlank, toSave, wrongIn, type Category, type Draft, type Expense, type Repeats } from "@/lib/expenses";
import { csvCell } from "@/lib/report-files";
import { say, when } from "@/lib/say";
import { cellsOf, readSheet, type Sheet } from "@/lib/sheet";
import { sorted, type SortValue } from "@/lib/sort";
import { useExpenses } from "@/lib/use-expenses";
import { cards } from "@/lib/cards";
import { cn } from "@/lib/utils";

/**
 * Expenses, beside the calendar and the statement of Profit & Loss: "What does it cost me to run my trading?" A small sheet to type
 * them in, one at a time or many, also from an Excel or CSV file, and the list of what is saved. What repeats is counted by itself
 * every time it is due. Both statements take them off after the result of trading (components/ExpenseRows.tsx).
 * Data: /api/expenses (api-python/traderboard/expenses.py). Amounts are typed and saved in dollars.
 */
const COLUMNS: [keyof Draft, string, string][] = [
  ["name", "Name", "min-w-[11rem]"], ["category", "Category", "min-w-[9.5rem]"], ["amount", "Amount in US dollars", "min-w-[6.5rem]"], ["repeats", "Repeats", "min-w-[8.5rem]"],
  ["from", "First paid on", "min-w-[8.5rem]"], ["until", "Last day, if it ends", "min-w-[8.5rem]"], ["note", "Note", "min-w-[9rem]"],
];
const BOX = "h-8 max-md:h-10 w-full min-w-0 rounded-md border border-input bg-background px-2 text-sm", MOST = 500;
const nice = (day: string) => when(day + "T12:00:00", { day: "numeric", month: "short", year: "numeric" });

/** The boxes of one expense, a table cell each. `wrong` marks those that can't be saved yet. */
function Boxes({ d, wrong, onChange, onPaste }: { d: Draft; wrong: (keyof Draft)[]; onChange: (d: Draft) => void; onPaste?: (e: ClipboardEvent) => void }) {
  const look = (k: keyof Draft) => ({ "aria-label": say(COLUMNS.find(c => c[0] === k)![1]), "aria-invalid": wrong.includes(k) || undefined, className: cn(BOX, wrong.includes(k) && "border-red-500 ring-1 ring-red-500") });
  const type = (k: keyof Draft) => ({ value: d[k], onChange: (e: { target: { value: string } }) => onChange({ ...d, [k]: e.target.value }), ...look(k) });
  const cell = (k: keyof Draft) => ({ className: "px-1 py-1 first:ps-3", "data-label": say(COLUMNS.find(c => c[0] === k)![1]) });
  return (
    <>
      <td {...cell("name")}><input maxLength={80} placeholder={say("For example: charting tool")} onPaste={onPaste} {...type("name")} /></td>
      <td {...cell("category")}><select {...type("category")}>{(Object.keys(CATEGORIES) as Category[]).map(k => <option key={k} value={k}>{say(CATEGORIES[k])}</option>)}</select></td>
      <td {...cell("amount")}><input inputMode="decimal" dir="ltr" placeholder="0.00" {...type("amount")} /></td>
      <td {...cell("repeats")}><select {...type("repeats")}>{!d.repeats && <option value="">{say("Choose")}</option>}{(Object.keys(REPEATS) as Repeats[]).map(k => <option key={k} value={k}>{say(REPEATS[k])}</option>)}</select></td>
      <td {...cell("from")}><input type="date" min="2009-01-01" {...type("from")} /></td>
      <td {...cell("until")}>{d.repeats === "once" ? <span className="px-2 text-muted-foreground">-</span> : <input type="date" min={d.from} {...type("until")} />}</td>
      <td {...cell("note")}><input maxLength={300} {...type("note")} /></td>
    </>
  );
}

type Line = Draft & { id: number };
let ids = 0;
const line = (d: Draft): Line => ({ ...d, id: ++ids });
const ask = (method: string, path: string, body?: unknown) => fetch(`/api/expenses${path}`, { method, ...(body ? { headers: { "content-type": "application/json" }, body: JSON.stringify(body) } : {}) }).catch(() => null);

function save(name: string, rows: (string | number)[][]) {
  const url = URL.createObjectURL(new Blob(["\ufeff" + rows.map(r => r.map(csvCell).join(",")).join("\r\n")], { type: "text/csv" })), a = document.createElement("a");
  a.href = url; a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
const HEAD = ["Name", "Category", "Amount (USD)", "Repeats", "First paid", "Until", "Note"];

export default function Expenses() {
  const today = localDay(), client = useQueryClient(), { toast } = useToast(), { data, isLoading, isError, refetch } = useExpenses();
  const done = () => client.invalidateQueries({ queryKey: ["expenses"] });
  return (
    <div className="space-y-6">
      <StatementsHead question={say("What does it cost you to run your trading?")} />
      <AddSheet today={today} onSaved={(added, skipped) => {
        void done();
        toast({ title: added ? say("Saved: {n}", { n: added }) : say("Nothing new to save"), description: skipped ? say("{n} were in your list already.", { n: skipped }) : say("Both statements count them now.") });
      }} />
      {isLoading ? <Skeleton className="h-64 rounded-xl" /> : isError || !data ? (
        <div className="space-y-3 rounded-xl border border-border p-6 text-sm"><p>{say("Your expenses could not be loaded right now.")}</p><Button size="sm" variant="outline" onClick={() => refetch()}>{say("Try again")}</Button></div>
      ) : <Saved items={data.items} today={data.today} onDone={() => void done()} />}
    </div>
  );
}

function AddSheet({ today, onSaved }: { today: string; onSaved: (added: number, skipped: number) => void }) {
  const [lines, setLines] = useState<Line[]>(() => [line(blank(today))]), [tried, setTried] = useState(false), [busy, setBusy] = useState(false), [problem, setProblem] = useState("");
  /** The sheet the lines came from, and which way round its dates are read. */
  const [from, setFrom] = useState<{ sheet: Sheet; unsure: boolean; dayFirst: boolean } | null>(null), pick = useRef<HTMLInputElement>(null), [over, setOver] = useState(false);
  const mine = lines.filter(l => !isBlank(l)), wrong = new Map(mine.map(l => [l.id, wrongIn(l, today)])), bad = [...wrong.values()].filter(w => w.length).length;

  const fill = (sheet: Sheet, dayFirst?: boolean) => {
    const read = draftsFrom(sheet, dayFirst);
    if (!read) { setProblem(say("No expenses were found in it. It needs a column with names and a column with amounts.")); return false; }
    setLines(old => [...(dayFirst == null ? old.filter(l => !isBlank(l)) : []), ...read.drafts.map(line)].slice(0, MOST));
    setFrom({ sheet, unsure: read.unsure, dayFirst: read.dayFirst }); setTried(true); setProblem("");
    return true;
  };
  const open = async (file: File) => { const sheet = await readSheet(file); if (sheet) fill(sheet); else setProblem(say("This file could not be read. Choose an Excel file (.xlsx) or a CSV file.")); };
  const send = async () => {
    setTried(true);
    if (!mine.length || bad) return;
    setBusy(true); setProblem("");
    const r = await ask("POST", "", { items: mine.map(toSave), skipSame: !!from }), body = (await r?.json().catch(() => null)) as { added: number; skipped: number } | null;
    setBusy(false);
    if (r?.ok && body) { setLines([line(blank(today))]); setTried(false); setFrom(null); onSaved(body.added, body.skipped); }
    else setProblem(r?.status === 409 ? say("Your list can hold {n} expenses.", { n: MOST }) : say("They could not be saved. Nothing was changed."));
  };
  const template = () => save("expenses-template.csv", [HEAD, ["Charting tool", "Subscriptions", 14.95, "Every month", `${today.slice(0, 4)}-01-05`, "", ""], ["Trading server", "Services", 8.99, "Every month", `${today.slice(0, 4)}-02-01`, "", ""], ["Trading course", "Education", 120, "Once", `${today.slice(0, 4)}-03-09`, "", "An example, write yours over it"]]);
  return (
    <Panel title={say("Add expenses")} icon={Plus} note={say("Type them like in a sheet, or bring your own. What repeats is counted by itself every time it is due.")} className={cn(over && "ring-2 ring-primary")}
      aside={<span className="flex flex-wrap gap-2">
        <Button size="sm" variant="outline" className="gap-1.5" onClick={() => pick.current?.click()}><Upload className="h-4 w-4" />{say("Upload a sheet")}</Button>
        <Button size="sm" variant="ghost" className="gap-1.5" onClick={template}><Download className="h-4 w-4" />{say("Example sheet")}</Button>
      </span>}>
      <input ref={pick} type="file" accept=".xlsx,.xlsm,.csv,.tsv,.txt" className="hidden" aria-label={say("Upload a sheet")} onChange={e => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void open(f); }} />
      <div onDragOver={e => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={e => { e.preventDefault(); setOver(false); const f = e.dataTransfer.files[0]; if (f) void open(f); }}>
        <div className="-mx-4 max-h-[28rem] overflow-auto max-md:max-h-none">
          <table ref={cards} className="cards w-full text-sm">
            <thead className="sticky top-0 z-10 bg-card text-xs text-muted-foreground"><tr>{COLUMNS.map(([k, name, wide]) => <th key={k} className={cn("px-2 pb-1 text-start font-medium first:ps-4", wide)}>{say(name)}</th>)}<th className="w-9" /></tr></thead>
            <tbody>
              {lines.map(l => (
                <tr key={l.id}>
                  <Boxes d={l} wrong={tried ? wrong.get(l.id) ?? [] : []} onChange={d => setLines(all => all.map(x => (x.id === l.id ? { ...d, id: l.id } : x)))}
                    onPaste={e => { const text = e.clipboardData.getData("text"); if (/[\t\n]/.test(text.trim()) && fill({ rows: cellsOf(text), shift: 0 })) e.preventDefault(); }} />
                  <td className="pe-3 text-end"><button type="button" aria-label={say("Remove this row")} title={say("Remove this row")} onClick={() => setLines(all => (all.length > 1 ? all.filter(x => x.id !== l.id) : [line(blank(today))]))} className="rounded p-1 text-muted-foreground hover:text-foreground"><X className="h-4 w-4" /></button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <Button size="sm" variant="outline" className="gap-1.5" disabled={lines.length >= MOST} onClick={() => setLines(all => [...all, line(blank(today))])}><Plus className="h-4 w-4" />{say("Add a row")}</Button>
          <Button size="sm" disabled={busy || !mine.length} onClick={() => void send()}>{mine.length > 1 ? say("Save {n} expenses", { n: mine.length }) : say("Save")}</Button>
          {from?.unsure && (
            <span className="flex items-center gap-2 text-sm">{say("Dates in this sheet are written")}
              <span className="seg text-xs">{([[true, "day / month"], [false, "month / day"]] as const).map(([v, name]) => <button key={name} type="button" aria-pressed={from.dayFirst === v} onClick={() => fill(from.sheet, v)} className={cn("px-3 py-1", from.dayFirst !== v && "text-muted-foreground")}>{say(name)}</button>)}</span>
            </span>
          )}
          <span role="status" className="text-sm">{problem || (tried && bad ? say("Rows to look at: {n}. Fill in the boxes with a red frame. Amounts are in US dollars.", { n: bad }) : from ? say("Look them over, then save.") : "")}</span>
        </div>
      </div>
    </Panel>
  );
}

const KEYS = ["name", "category", "each", "repeats", "from", "next", "total"] as const;
type Key = (typeof KEYS)[number];
const VALUE: Record<Key, (e: Expense) => SortValue> = { name: e => e.name, category: e => CATEGORIES[e.category], each: e => e.each, repeats: e => A_MONTH[e.repeats], from: e => e.from, next: e => e.next, total: e => e.total };

function Saved({ items, today, onDone }: { items: Expense[]; today: string; onDone: () => void }) {
  const [sort, setSort] = useSort<Key>("tb_expenses_sort", KEYS, { key: "total", down: true }), [edit, setEdit] = useState<{ id: number; d: Draft } | null>(null), { toast } = useToast();
  const monthly = items.filter(e => e.next && e.from <= today).reduce((a, e) => a + e.each * A_MONTH[e.repeats], 0), total = items.reduce((a, e) => a + e.total, 0);
  const send = async (method: "PUT" | "DELETE", id: number, body?: unknown) => {
    const r = await ask(method, `/${id}`, body);
    if (r?.ok || r?.status === 404) { setEdit(null); onDone(); } else toast({ title: say("It could not be saved. Nothing was changed."), variant: "destructive" });
  };
  const head = (id: Key, label: string, end?: boolean) => <th className={cn(TH, end ? "text-end" : "text-start")} aria-sort={ariaSort(sort, id)}><SortButton id={id} label={label} sort={sort} onSort={setSort} names={!end && id !== "from" && id !== "next"} /></th>;
  const icon = (label: string, Icon: typeof X, onClick?: () => void, more?: string): ReactNode => <Button type="button" variant="ghost" size="icon" className={cn("h-8 w-8", more)} title={label} aria-label={label} onClick={onClick}><Icon className="h-3.5 w-3.5" /></Button>;
  return (
    <Panel title={say("Your expenses")} icon={Wallet}
      note={items.length ? <>{say("What repeats now")}: <Ltr className="font-semibold text-foreground">{amt(monthly)}</Ltr> {say("a month")} · {say("Paid so far")}: <Ltr className="font-semibold text-foreground">{amt(total)}</Ltr></> : say("Nothing here yet. Add your first one above.")}
      aside={items.length ? <Button size="sm" variant="outline" className="gap-1.5" onClick={() => save(`expenses-${today}.csv`, [HEAD, ...items.map(e => [e.name, CATEGORIES[e.category], e.amount, REPEATS[e.repeats], e.from, e.until ?? "", e.note ?? ""])])}><Download className="h-4 w-4" />{say("Download for a spreadsheet")}</Button> : undefined}>
      {!!items.length && (
        <div className="-mx-4 overflow-x-auto">
          <table ref={cards} className="cards w-full text-sm">
            <thead className="text-xs text-muted-foreground"><tr>{head("name", say("Name"))}{head("category", say("Category"))}{head("each", say("Amount"), true)}{head("repeats", say("Repeats"))}{head("from", say("First paid on"))}{head("next", say("Next payment"))}{head("total", say("Paid so far"), true)}<th className={TH} /></tr></thead>
            <tbody>
              {sorted(items, VALUE[sort.key], sort.down).map(e => edit?.id === e.id ? (
                <tr key={e.id} className="border-t border-border"><td colSpan={8} className="py-1">
                  <table className="cards w-full"><tbody><tr>
                    <Boxes d={edit.d} wrong={wrongIn(edit.d, today)} onChange={d => setEdit({ id: e.id, d })} />
                    <td className="whitespace-nowrap pe-3 text-end">
                      {icon(say("Save"), Check, () => { if (!wrongIn(edit.d, today).length) void send("PUT", e.id, toSave(edit.d)); }, "text-primary")}{icon(say("Cancel"), X, () => setEdit(null))}
                    </td>
                  </tr></tbody></table>
                </td></tr>
              ) : (
                <tr key={e.id} className="border-t border-border">
                  <td className={TD}><bdi className="font-medium">{e.name}</bdi>{e.note && <span className="block text-xs text-muted-foreground"><bdi>{e.note}</bdi></span>}</td>
                  <td className={TD}>{say(CATEGORIES[e.category])}</td>
                  <td className={cn(TD, "text-end")}><Ltr>{amt(e.each, 2)}</Ltr></td>
                  <td className={TD}>{say(REPEATS[e.repeats])}</td>
                  <td className={cn(TD, "whitespace-nowrap")}>{nice(e.from)}</td>
                  <td className={cn(TD, "whitespace-nowrap")}>{e.next ? nice(e.next) : <span className="text-muted-foreground">{e.until && e.repeats !== "once" ? say("Ended {day}", { day: nice(e.until) }) : "-"}</span>}</td>
                  <td className={cn(TD, "card-net text-end")}><Ltr className="font-semibold">{amt(e.total)}</Ltr>{e.times > 1 && <span className="block text-xs text-muted-foreground">{say("{n} payments", { n: e.times })}</span>}</td>
                  <td className={cn(TD, "whitespace-nowrap text-end")}>
                    {icon(say("Edit"), Pencil, () => setEdit({ id: e.id, d: draftOf(e) }))}
                    <AlertDialog>
                      <AlertDialogTrigger asChild>{icon(say("Delete"), Trash2, undefined, "text-muted-foreground hover:text-destructive")}</AlertDialogTrigger>
                      <AlertDialogContent>
                        <AlertDialogHeader><AlertDialogTitle>{say("Delete this expense?")}</AlertDialogTitle>
                          <AlertDialogDescription><bdi>{e.name}</bdi>, {dollars(e.amount.toLocaleString("en-US"))}. {say("Its past payments leave both statements too. If you only stopped paying it, edit it and set its last day.")}</AlertDialogDescription></AlertDialogHeader>
                        <AlertDialogFooter><AlertDialogCancel>{say("Cancel")}</AlertDialogCancel><AlertDialogAction className="bg-destructive text-destructive-foreground hover:bg-destructive/90" onClick={() => void send("DELETE", e.id)}>{say("Delete")}</AlertDialogAction></AlertDialogFooter>
                      </AlertDialogContent>
                    </AlertDialog>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="mt-3 text-xs text-muted-foreground">{say("Expenses are taken off in both statements after the result of your trades. Net P&L, your trades and your balance stay as they are.")}</p>
    </Panel>
  );
}
