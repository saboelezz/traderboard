import { useRef, useState, type DragEvent, type ReactNode } from "react";
import { Link } from "wouter";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { AlertCircle, CheckCircle2, Download, FileText, FileUp, Info, Link2, Loader2, ShieldCheck } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useImportText, type ImportKey } from "@/lib/import-text";
import { useI18n } from "@/lib/i18n";
import { ExportHelp, Guide } from "@/components/Guide";
import { cn } from "@/lib/utils";

// ── what the API answers (routes/import.ts) ──────────────────────────────────

interface PreviewTrade {
  timestamp: string; symbol: string; direction: "buy" | "sell"; positionSize: number;
  entryPrice: number; exitPrice: number | null; fees: number; realizedPnl: number | null; isOpen: boolean;
}
interface ImportReply {
  imported: number; updated: number; duplicates: number; skipped: number; failed: number;
  issues: { row: number; code: string; value?: string }[];
  notes: { code: string; count: number; value?: string }[];
  preview: PreviewTrade[];
  totals: { trades: number; closed: number; netPnl: number; from: string | null; to: string | null } | null;
  problem?: string | null;
  missing?: string[];
  question?: string | null;
  headers?: string[];
  timeZone?: { value: string; fromFile: boolean };
}

interface Choices {
  exchange: "binance" | "bybit" | "okx" | "manual";
  instrumentType: "spot" | "futures" | "options";
  timeZone?: string;
  dateOrder?: "dmy" | "mdy";
  columns?: Record<string, string>;
}

class ImportError extends Error {
  constructor(readonly code: ImportKey) { super(code); }
}

async function post(url: string, body: unknown): Promise<ImportReply> {
  const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const reply = await r.json().catch(() => null);
  if (r.status === 413) throw new ImportError("too_big");
  if (!r.ok || !reply) throw new ImportError(reply?.code ?? "failed");
  return reply;
}

/** Excel saves some CSV files as UTF-16. A workbook or ZIP file starts with "PK". */
async function readText(file: File): Promise<string> {
  if (file.size > 4 * 1024 * 1024) throw new ImportError("too_big");
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (bytes[0] === 0x50 && bytes[1] === 0x4b) throw new ImportError("not_text");
  const encoding = bytes[0] === 0xff && bytes[1] === 0xfe ? "utf-16le" : bytes[0] === 0xfe && bytes[1] === 0xff ? "utf-16be" : "utf-8";
  return new TextDecoder(encoding).decode(bytes);
}

// No example row: one left in by mistake would be imported as a real trade.
const TEMPLATE = "open_time,close_time,symbol,direction,size,entry_price,exit_price,fees,notes\r\n";

function downloadTemplate() {
  const url = URL.createObjectURL(new Blob(["﻿" + TEMPLATE], { type: "text/csv" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = "trades-template.csv";
  a.click();
  URL.revokeObjectURL(url);
}

const money = (n: number) => `${n < 0 ? "-" : ""}$${Math.abs(n).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const amount = (n: number) => n.toLocaleString("en-US", { maximumSignificantDigits: 8 });
const day = (iso: string) => new Date(iso).toLocaleDateString("en-CA");
const myZone = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";

// ── shared pieces ────────────────────────────────────────────────────────────

function Message({ tone, children }: { tone: "error" | "info" | "good"; children: ReactNode }) {
  const Icon = tone === "good" ? CheckCircle2 : tone === "error" ? AlertCircle : Info;
  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={cn("flex items-start gap-2 rounded-lg border p-3 text-sm", {
        "border-destructive/40 bg-destructive/5": tone === "error",
        "border-border bg-muted/40": tone === "info",
        "border-green-500/40 bg-green-500/5": tone === "good",
      })}
    >
      <Icon className={cn("mt-0.5 h-4 w-4 shrink-0", tone === "error" ? "text-destructive" : tone === "good" ? "text-green-500" : "text-muted-foreground")} />
      <div className="min-w-0 flex-1 space-y-1">{children}</div>
    </div>
  );
}

/** Rows that were left out and why, and anything the customer should know about the numbers. */
function Remarks({ reply }: { reply: ImportReply }) {
  const tx = useImportText();
  const known = (key: string) => key as ImportKey;
  return (
    <>
      {reply.issues.length > 0 && (
        <Message tone="error">
          <p className="font-medium">{tx("issues", { n: reply.failed })}</p>
          <ul className={cn("space-y-1 text-xs text-muted-foreground", reply.issues.length > 6 && "max-h-40 overflow-y-auto")}>
            {reply.issues.slice(0, 20).map((issue, i) => (
              <li key={i}>
                {issue.row > 0 && <span className="font-medium text-foreground">{tx("row", { n: issue.row })}: </span>}
                {tx(known(`r_${issue.code}`))}
                {issue.value && <> (<bdi className="font-mono">{issue.value}</bdi>)</>}
              </li>
            ))}
            {reply.failed > 20 && <li>{tx("more", { n: reply.failed - 20 })}</li>}
          </ul>
        </Message>
      )}
      {reply.notes.map((n, i) => <Message key={i} tone="info"><p>{tx(known(`n_${n.code}`), { n: n.count, v: n.value ?? "" })}</p></Message>)}
    </>
  );
}

function Finished({ reply, onAgain }: { reply: ImportReply; onAgain: () => void }) {
  const tx = useImportText();
  const changed = reply.imported + reply.updated > 0;
  const range = reply.totals?.from && reply.totals.to ? `?from=${day(reply.totals.from)}&to=${day(reply.totals.to)}` : "";
  return (
    <div className="space-y-4">
      <Message tone={changed ? "good" : "info"}>
        <p className="font-medium">{changed ? tx("done") : tx("noneFound")}</p>
        {reply.imported > 0 && <p>{tx("doneCount", { n: reply.imported })}</p>}
        {reply.updated > 0 && <p>{tx("doneUpdated", { n: reply.updated })}</p>}
        {reply.duplicates > 0 && <p className="text-muted-foreground">{tx("duplicates", { n: reply.duplicates })}</p>}
      </Message>
      <Remarks reply={reply} />
      <div className="flex flex-wrap gap-3">
        {changed && <Button asChild><Link href={`/trades${range}`}>{tx("view")}</Link></Button>}
        <Button variant="outline" onClick={onAgain}>{tx("another")}</Button>
      </div>
      {changed && <Guide onImport={onAgain} />}
    </div>
  );
}

function Preview({ reply }: { reply: ImportReply }) {
  const tx = useImportText();
  const { totals, preview } = reply;
  if (!totals || totals.trades === 0) return null;
  const facts: [string, string, string?][] = [
    [tx("found"), String(totals.trades)],
    [tx("closed"), String(totals.closed)],
    [tx("open"), String(totals.trades - totals.closed)],
    [tx("net"), money(totals.netPnl), totals.netPnl >= 0 ? "text-green-500" : "text-red-500"],
  ];
  return (
    <div className="space-y-4">
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {facts.map(([label, value, color]) => (
          <div key={label} className="rounded-lg border border-border p-3">
            <dt className="text-xs text-muted-foreground">{label}</dt>
            <dd className={cn("mt-1 text-lg font-semibold", color)}><bdi dir="ltr">{value}</bdi></dd>
          </div>
        ))}
      </dl>
      {totals.from && totals.to && (
        <p className="text-xs text-muted-foreground">{tx("dates")}: <bdi dir="ltr">{day(totals.from)} → {day(totals.to)}</bdi></p>
      )}
      <div className="max-h-80 overflow-auto rounded-lg border border-border">
        <Table>
          <TableHeader>
            <TableRow>
              {(["c_date", "c_symbol", "c_side", "c_size", "c_entry", "c_exit", "c_fees", "c_net"] as const).map((c, i) => (
                <TableHead key={c} className={cn("whitespace-nowrap", i > 2 && "text-end")}>{tx(c)}</TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {preview.map((t, i) => {
              const net = t.realizedPnl === null ? null : t.realizedPnl - t.fees;
              const cells = [amount(t.positionSize), amount(t.entryPrice), t.exitPrice === null ? "—" : amount(t.exitPrice), money(t.fees)];
              return (
                <TableRow key={i}>
                  <TableCell className="whitespace-nowrap text-xs"><bdi dir="ltr">{new Date(t.timestamp).toLocaleString("sv-SE").slice(0, 16)}</bdi></TableCell>
                  <TableCell className="font-medium"><bdi dir="ltr">{t.symbol}</bdi></TableCell>
                  <TableCell>{tx(t.direction === "buy" ? "long" : "short")}</TableCell>
                  {cells.map((c, j) => <TableCell key={j} className="whitespace-nowrap text-end"><bdi dir="ltr">{c}</bdi></TableCell>)}
                  <TableCell className={cn("whitespace-nowrap text-end font-medium", net !== null && (net >= 0 ? "text-green-500" : "text-red-500"))}>
                    {net === null ? <span className="text-muted-foreground">{tx("open")}</span> : <bdi dir="ltr">{money(net)}</bdi>}
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>
      {totals.trades > preview.length && <p className="text-xs text-muted-foreground">{tx("first", { n: preview.length })}</p>}
    </div>
  );
}

// ── file ─────────────────────────────────────────────────────────────────────

function FileImport() {
  const tx = useImportText();
  const { lang } = useI18n();
  const queryClient = useQueryClient();
  const picker = useRef<HTMLInputElement>(null);
  const [source, setSource] = useState<{ name: string; text: string } | null>(null);
  const [choices, setChoices] = useState<Choices>({ exchange: "binance", instrumentType: "spot" });
  const [pasting, setPasting] = useState(false);
  const [pasted, setPasted] = useState("");
  const [picked, setPicked] = useState<Record<string, string>>({});
  const [dragging, setDragging] = useState(false);
  const [readError, setReadError] = useState<ImportKey | null>(null);

  const send = (dryRun: boolean) => (v: { text: string; choices: Choices }) =>
    post("/api/trades/import", { csvData: v.text, dryRun, ...v.choices });
  const check = useMutation({ mutationFn: send(true) });
  const save = useMutation({ mutationFn: send(false), onSuccess: () => queryClient.invalidateQueries() });

  const start = (name: string, text: string, next = choices) => {
    setSource({ name, text });
    setChoices(next);
    save.reset();
    check.mutate({ text, choices: next });
  };
  const update = (patch: Partial<Choices>) => {
    const next = { ...choices, ...patch };
    if (source) start(source.name, source.text, next);
    else setChoices(next);
  };
  const applyColumns = () => {
    const { price, ...rest } = picked;
    // With an exit price, each row is a whole trade and the other price is its entry.
    const prices: Record<string, string> = !price ? {} : rest.exitPrice ? { entryPrice: price } : { price };
    update({ columns: { ...choices.columns, ...rest, ...prices } });
  };
  const reset = () => {
    setSource(null); setPicked({}); setPasted(""); setPasting(false); setReadError(null);
    setChoices(({ exchange, instrumentType }) => ({ exchange, instrumentType }));
    check.reset(); save.reset();
  };
  const open = async (file?: File) => {
    if (!file) return;
    reset();
    try {
      // Answers about one file do not carry over to the next.
      start(file.name, await readText(file), { exchange: choices.exchange, instrumentType: choices.instrumentType });
    } catch (e) {
      setReadError(e instanceof ImportError ? e.code : "failed");
    }
  };
  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setDragging(false);
    void open(e.dataTransfer.files[0]);
  };

  const reply = check.data;
  const error = readError ?? (check.error ?? save.error as Error | null);
  const errorKey: ImportKey | null = !error ? null : typeof error === "string" ? error : error instanceof ImportError ? error.code : "failed";
  const count = (reply?.imported ?? 0) + (reply?.updated ?? 0);
  const ready = reply && !reply.problem && !reply.missing?.length && !reply.question;

  if (save.data) return <Finished reply={save.data} onAgain={reset} />;

  return (
    <div className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label>{tx("exchange")}</Label>
          <Select value={choices.exchange} onValueChange={v => update({ exchange: v as Choices["exchange"], timeZone: undefined, columns: undefined })}>
            <SelectTrigger data-testid="import-exchange"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="binance">Binance</SelectItem>
              <SelectItem value="bybit">Bybit</SelectItem>
              <SelectItem value="okx">OKX</SelectItem>
              <SelectItem value="manual">{tx("other")}</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-2">
          <Label>{tx("market")}</Label>
          <Select value={choices.instrumentType} onValueChange={v => update({ instrumentType: v as Choices["instrumentType"] })}>
            <SelectTrigger data-testid="import-market"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="spot">{tx("spot")}</SelectItem>
              <SelectItem value="futures">{tx("futures")}</SelectItem>
              <SelectItem value="options">{tx("options")}</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      <input ref={picker} type="file" accept=".csv,.txt,.tsv,text/csv" className="hidden" data-testid="import-file"
        onChange={e => { void open(e.target.files?.[0]); e.target.value = ""; }} />

      {!source ? (
        <>
          <div
            onDragOver={e => { e.preventDefault(); setDragging(true); }}
            onDragLeave={() => setDragging(false)}
            onDrop={onDrop}
            className={cn("flex flex-col items-center gap-3 rounded-xl border-2 border-dashed p-8 text-center transition-colors",
              dragging ? "border-primary bg-primary/5" : "border-border")}
          >
            <FileUp className="h-8 w-8 text-muted-foreground" />
            <p className="font-medium">{tx("drop")}</p>
            <div className="flex flex-wrap items-center justify-center gap-3">
              <Button type="button" onClick={() => picker.current?.click()}>{tx("choose")}</Button>
              <Button type="button" variant="ghost" onClick={() => setPasting(p => !p)} aria-expanded={pasting}>{tx("orPaste")}</Button>
            </div>
          </div>
          {pasting && (
            <div className="space-y-2">
              <Label htmlFor="import-paste">{tx("pasteLabel")}</Label>
              <Textarea id="import-paste" dir="ltr" value={pasted} onChange={e => setPasted(e.target.value)} className="min-h-[160px] font-mono text-xs"
                placeholder="open_time,symbol,direction,size,entry_price,exit_price,fees" />
              <Button type="button" disabled={!pasted.trim()} onClick={() => start(tx("pasted"), pasted)}>{tx("check")}</Button>
            </div>
          )}
        </>
      ) : (
        <div className="flex flex-wrap items-center gap-3 rounded-lg border border-border p-3">
          <FileText className="h-4 w-4 shrink-0 text-muted-foreground" />
          <bdi className="min-w-0 flex-1 truncate text-sm font-medium">{source.name}</bdi>
          <Button type="button" variant="outline" size="sm" onClick={reset}>{tx("change")}</Button>
        </div>
      )}

      {check.isPending && (
        <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" />{tx("checking")}</p>
      )}
      {errorKey && <Message tone="error"><p>{tx(errorKey)}</p></Message>}

      {reply && !check.isPending && (
        <>
          {reply.problem && <Message tone="error"><p>{tx(reply.problem as ImportKey)}</p></Message>}

          {!reply.problem && !!reply.missing?.length && (
            <div className="space-y-4 rounded-lg border border-border p-4">
              <div>
                <p className="font-medium">{tx("missingTitle")}</p>
                <p className="text-sm text-muted-foreground">{tx("missingHint")}</p>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                {[...reply.missing, ...(reply.missing.includes("price") ? ["exitPrice"] : [])].map(field => (
                  <div key={field} className="space-y-2">
                    <Label>{tx(`f_${field}` as ImportKey)}{field === "exitPrice" && <span className="text-xs text-muted-foreground"> ({tx("optional")})</span>}</Label>
                    <Select value={picked[field] ?? ""} onValueChange={v => setPicked(p => ({ ...p, [field]: v }))}>
                      <SelectTrigger data-testid={`column-${field}`}><SelectValue placeholder={tx("pick")} /></SelectTrigger>
                      <SelectContent>
                        {[...new Set(reply.headers)].map(h => <SelectItem key={h} value={h}><bdi>{h}</bdi></SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>
                ))}
              </div>
              <Button type="button" disabled={reply.missing.some(f => !picked[f])} onClick={applyColumns}>{tx("apply")}</Button>
            </div>
          )}

          {!reply.problem && !reply.missing?.length && reply.question && (
            <div className="space-y-3 rounded-lg border border-border p-4">
              <div>
                <p className="font-medium">{tx("dateTitle")}</p>
                <p className="text-sm text-muted-foreground">{tx("dateHint", { v: `⁦${reply.question.split(/[\sT,]/)[0]}⁩` })}</p>
              </div>
              <div className="flex flex-wrap gap-3">
                {(["dmy", "mdy"] as const).map(order => (
                  <Button key={order} type="button" variant="outline" onClick={() => update({ dateOrder: order })}>{readAs(reply.question!, order, lang)}</Button>
                ))}
              </div>
            </div>
          )}

          {ready && (
            <>
              {reply.timeZone?.fromFile ? (
                <p className="text-xs text-muted-foreground">{tx("tzFile", { v: `⁦${reply.timeZone.value}⁩` })}</p>
              ) : myZone !== "UTC" && (
                <div className="flex flex-wrap items-center gap-3">
                  <Label className="text-sm">{tx("tzLabel")}</Label>
                  <Select value={reply.timeZone?.value === "UTC" ? "UTC" : myZone} onValueChange={v => update({ timeZone: v })}>
                    <SelectTrigger className="w-auto min-w-[200px]" data-testid="import-zone"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="UTC">UTC</SelectItem>
                      <SelectItem value={myZone}>{tx("tzMine", { v: `⁦${myZone}⁩` })}</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              )}

              {count === 0 && <Message tone="info"><p>{tx(reply.duplicates > 0 ? "nothingNew" : "nothing")}</p></Message>}
              <Preview reply={reply} />
              {(reply.updated > 0 || reply.duplicates > 0 || reply.skipped > 0) && (
                <ul className="space-y-1 text-sm text-muted-foreground">
                  {reply.updated > 0 && <li>{tx("updates", { n: reply.updated })}</li>}
                  {reply.duplicates > 0 && count > 0 && <li>{tx("duplicates", { n: reply.duplicates })}</li>}
                  {reply.skipped > 0 && <li>{tx("skipped", { n: reply.skipped })}</li>}
                </ul>
              )}
              <Remarks reply={reply} />
              {count > 0 && (
                <Button type="button" className="w-full gap-2" disabled={save.isPending} data-testid="import-confirm"
                  onClick={() => save.mutate({ text: source!.text, choices })}>
                  {save.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
                  {save.isPending ? tx("importing") : tx("import", { n: count })}
                </Button>
              )}
            </>
          )}
        </>
      )}
    </div>
  );
}

/** "05/11/2026" as "5 November 2026" or "11 May 2026", so the choice is easy to see. */
function readAs(raw: string, order: "dmy" | "mdy", lang: string): string {
  const [a, b, y] = raw.split(/[\sT,]/)[0].split(/[-/.]/).map(Number);
  const [d, m] = order === "dmy" ? [a, b] : [b, a];
  // Arabic defaults to the Hijri calendar in some regions; trade files use the Gregorian one.
  return new Intl.DateTimeFormat(`${lang}-u-ca-gregory-nu-latn`, { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" })
    .format(Date.UTC(y < 100 ? 2000 + y : y, m - 1, d));
}

// ── connection ───────────────────────────────────────────────────────────────

function Connect() {
  const tx = useImportText();
  const queryClient = useQueryClient();
  const [form, setForm] = useState({ exchange: "binance", instrumentType: "spot", apiKey: "", apiSecret: "", startDate: "", endDate: "", symbols: "" });
  const set = (patch: Partial<typeof form>) => setForm(f => ({ ...f, ...patch }));
  const load = useMutation({
    mutationFn: () => post("/api/tba/import/exchange-api", form),
    onSuccess: () => {
      set({ apiKey: "", apiSecret: "" }); // keys are not kept on the page either
      void queryClient.invalidateQueries();
    },
  });
  const ready = form.apiKey.trim().length >= 8 && form.apiSecret.trim().length >= 8;

  if (load.data) return <Finished reply={load.data} onAgain={() => load.reset()} />;

  return (
    <form className="space-y-5" onSubmit={e => { e.preventDefault(); if (ready) load.mutate(); }}>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label>{tx("apiExchange")}</Label>
          <Select value={form.exchange} onValueChange={exchange => set({ exchange })}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="binance">Binance</SelectItem>
              <SelectItem value="bybit">Bybit</SelectItem>
            </SelectContent>
          </Select>
          <p className="text-xs text-muted-foreground">{tx("okx")}</p>
        </div>
        <div className="space-y-2">
          <Label>{tx("market")}</Label>
          <Select value={form.instrumentType} onValueChange={instrumentType => set({ instrumentType })}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="spot">{tx("spot")}</SelectItem>
              <SelectItem value="futures">{tx("futures")}</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>
      {(["apiKey", "apiSecret"] as const).map(name => (
        <div key={name} className="space-y-2">
          <Label htmlFor={name}>{tx(name === "apiKey" ? "key" : "secret")}</Label>
          <Input id={name} dir="ltr" type="password" autoComplete="off" value={form[name]} onChange={e => set({ [name]: e.target.value })} />
        </div>
      ))}
      <div className="space-y-2">
        <Label htmlFor="symbols">{tx("symbols")} <span className="text-xs text-muted-foreground">({tx("optional")})</span></Label>
        <Input id="symbols" dir="ltr" value={form.symbols} onChange={e => set({ symbols: e.target.value })} placeholder="BTCUSDT, ETHUSDT" />
        <p className="text-xs text-muted-foreground">{tx(form.exchange === "binance" ? "symbolsBinance" : "symbolsBybit")}</p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        {(["startDate", "endDate"] as const).map(name => (
          <div key={name} className="space-y-2">
            <Label htmlFor={name}>{tx(name === "startDate" ? "from" : "to")} <span className="text-xs text-muted-foreground">({tx("optional")})</span></Label>
            <Input id={name} type="date" value={form[name]} onChange={e => set({ [name]: e.target.value })} />
          </div>
        ))}
      </div>
      {load.error && <Message tone="error"><p>{tx(load.error instanceof ImportError ? load.error.code : "failed")}</p></Message>}
      <div className="space-y-2">
        <Button type="submit" className="w-full gap-2" disabled={!ready || load.isPending}>
          {load.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Link2 className="h-4 w-4" />}
          {tx(load.isPending ? "connecting" : "connect")}
        </Button>
        {!ready && <p className="text-center text-xs text-muted-foreground">{tx("required")}</p>}
      </div>
    </form>
  );
}

// ── page ─────────────────────────────────────────────────────────────────────

export default function Import() {
  const tx = useImportText();
  const [tab, setTab] = useState<"file" | "api">("file");

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">{tx("title")}</h1>
        <p className="mt-1 text-muted-foreground">{tx("subtitle")}</p>
      </div>

      <div role="tablist" className="flex w-fit items-center gap-1 rounded-lg bg-muted/50 p-1">
        {([["file", "tabFile", FileUp], ["api", "tabApi", Link2]] as const).map(([key, label, Icon]) => (
          <button key={key} type="button" role="tab" aria-selected={tab === key} onClick={() => setTab(key)}
            className={cn("flex items-center gap-2 rounded-md px-4 py-2 text-sm font-medium transition-colors",
              tab === key ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground")}>
            <Icon className="h-4 w-4" />{tx(label)}
          </button>
        ))}
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-3">
        <Card className="min-w-0 lg:col-span-2">
          {tab === "api" && (
            <CardHeader>
              <CardTitle>{tx("apiTitle")}</CardTitle>
              <CardDescription>{tx("apiDesc")}</CardDescription>
            </CardHeader>
          )}
          <CardContent className={cn(tab === "file" && "pt-6")}>{tab === "file" ? <FileImport /> : <Connect />}</CardContent>
        </Card>

        <Card>
          {tab === "file" ? (
            <>
              <CardHeader><CardTitle className="text-lg">{tx("helpTitle")}</CardTitle></CardHeader>
              <CardContent className="space-y-5 text-sm text-muted-foreground">
                <ol className="list-decimal space-y-2 ps-5">
                  <li className="space-y-2"><p>{tx("help1")}</p><ExportHelp /></li><li>{tx("help2")}</li><li>{tx("help3")}</li>
                </ol>
                <div className="space-y-2 border-t border-border pt-4">
                  <p className="font-medium text-foreground">{tx("templateTitle")}</p>
                  <p>{tx("templateText")} {tx("templateHint")}</p>
                  <Button type="button" variant="outline" size="sm" className="gap-2" onClick={downloadTemplate}><Download className="h-4 w-4" />{tx("template")}</Button>
                </div>
              </CardContent>
            </>
          ) : (
            <>
              <CardHeader><CardTitle className="flex items-center gap-2 text-lg"><ShieldCheck className="h-5 w-5 shrink-0 text-primary" />{tx("safeTitle")}</CardTitle></CardHeader>
              <CardContent className="text-sm text-muted-foreground">{tx("safeText")}</CardContent>
            </>
          )}
        </Card>
      </div>
    </div>
  );
}
