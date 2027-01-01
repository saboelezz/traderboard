import { MyDataHead } from "@/components/MyData";
import { spanDates } from "@/lib/span";
import { dollars, withMinus } from "@/lib/currency";
import { CoinLogo } from "@/components/CoinLogo";
import { listed, say } from "@/lib/say";
import { useEffect, useRef, useState, type DragEvent, type ReactNode } from "react";
import { Link, useSearch } from "wouter";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { AlertCircle, CandlestickChart, CheckCircle2, ChevronDown, Download, FileText, FileUp, Info, Link2, Loader2, ShieldCheck } from "lucide-react";
import { OwnTrades } from "@/components/Example";
import { Panel } from "@/components/Panel";
import { IsItComplete, TradeSources } from "@/components/TradeSources";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useImportText, type ImportKey } from "@/lib/import-text";
import { useI18n } from "@/lib/i18n";
import { ExportHelp, Guide } from "@/components/Guide";
import { useGuide } from "@/lib/guide";
import { useGuideText } from "@/lib/guide-text";
import { LINKS_KEY, useExchangeLinks } from "@/components/ExchangeLinks";
import { CONNECTED, KeyPromise, KeySteps, WAYS, type Connected } from "@/components/KeySteps";
import { useDataHealth } from "@/lib/data-health";
import { exampleKind, inExample } from "@/lib/example";
import { sizeText } from "@/lib/forex";
import { MetaTraderSteps } from "@/components/MetaTrader";
import { MetaTraderLive, MetaTraderSafe } from "@/components/MetaTraderLive";
import { oneOf, useKept } from "@/lib/use-kept";
import { Checkbox } from "@/components/ui/checkbox";
import { cn } from "@/lib/utils";

// ── what the API answers (routes/import.ts) ──────────────────────────────────

interface PreviewTrade {
  timestamp: string; symbol: string; direction: "buy" | "sell"; positionSize: number; lots?: number | null;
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
  /** Whose layout the file has, when it is one we know. */
  looksLike?: { exchange: Choices["exchange"]; market: Choices["instrumentType"] } | null;
  /** The exchange stays connected and new trades arrive by themselves. */
  linked?: boolean; leftOut?: string | null; older?: boolean;
  /** What a MetaTrader report tells besides its trades. */
  metatrader?: { deposits: number; withdrawals: number; balance: boolean };
}

interface Choices {
  exchange: "binance" | "bybit" | "okx" | "bitget" | "kucoin" | "metatrader" | "manual";
  instrumentType: "spot" | "futures" | "options";
  timeZone?: string;
  dateOrder?: "dmy" | "mdy";
  columns?: Record<string, string>;
  /** Read the file as chosen, even though it looks like another exchange. */
  asChosen?: boolean;
}

const EXCHANGE_NAMES: Record<Choices["exchange"], string> = { binance: "Binance", bybit: "Bybit", okx: "OKX", bitget: "Bitget", kucoin: "KuCoin", metatrader: "MetaTrader", manual: "" };

class ImportError extends Error {
  constructor(readonly code: ImportKey, readonly problems: string[] = []) { super(code); }
}

async function post(url: string, body: unknown): Promise<ImportReply> {
  const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const reply = await r.json().catch(() => null);
  if (r.status === 413) throw new ImportError("too_big");
  if (!r.ok || !reply) throw new ImportError(reply?.code ?? "failed", reply?.problems ?? []);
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

const money = (n: number) => withMinus(n, dollars(Math.abs(n).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }))); // files are in dollars
const amount = (n: number) => n.toLocaleString("en-US", { maximumSignificantDigits: 8 });
const day = (iso: string) => new Date(iso).toLocaleDateString("en-CA");
/** Server time of most MetaTrader brokers (GMT+2, GMT+3 in summer); the server uses it by default. */
const BROKER_ZONE = "Europe/Athens";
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
                {issue.code === "no_dollar_price" ? say("No dollar price was found for this pair") : tx(known(`r_${issue.code}`))}
                {issue.value && <> (<bdi className="font-mono">{issue.value}</bdi>)</>}
              </li>
            ))}
            {reply.failed > 20 && <li>{tx("more", { n: reply.failed - 20 })}</li>}
          </ul>
        </Message>
      )}
      {reply.notes.map((n, i) => <Message key={i} tone="info"><p>{n.code === "coin_to_coin" ? say("Convert trades from one coin to another, left out because no dollar price was found: {n}", { n: n.count }) : n.code === "bybit_one_time" ? say("This Bybit file doesn't say when each trade was opened, so habits based on holding time can't be checked. Export Trade History instead of Closed P&L to include them.") : tx(known(`n_${n.code}`), { n: n.count, v: n.value ?? "" })}</p></Message>)}
    </>
  );
}

const LEFT_OUT: Record<string, () => string> = {
  futures_off: () => say("Futures trades were not read, because Enable Futures is off for this key. Your futures balance is still shown."),
  futures_refused: () => say("Futures trades could not be read with this key. Everything else was."),
  spot_refused: () => say("Spot trades could not be read with this key. Futures trades were."),
};

function Finished({ reply, onAgain }: { reply: ImportReply; onAgain: () => void }) {
  const tx = useImportText();
  const changed = reply.imported + reply.updated > 0, money = reply.metatrader?.balance;
  // The first review comes first: it says what to do next from the very first finished trade.
  const gx = useGuideText(), { data: guide } = useGuide(), reviewable = changed && !!reply.totals?.closed, first = reviewable && !!guide && !guide.reviewSeen;
  const range = reply.totals?.from && reply.totals.to ? `?from=${day(reply.totals.from)}&to=${day(reply.totals.to)}` : "";
  return (
    <div className="space-y-4">
      {reply.linked && <Message tone="good"><p className="font-medium">{tx("linked")}</p></Message>}
      <Message tone={changed || money ? "good" : "info"}>
        <p className="font-medium">{changed || money ? tx("done") : tx("noneFound")}</p>
        {reply.imported > 0 && <p>{tx("doneCount", { n: reply.imported })}</p>}
        {reply.updated > 0 && <p>{tx("doneUpdated", { n: reply.updated })}</p>}
        {reply.duplicates > 0 && <p className="text-muted-foreground">{tx("duplicates", { n: reply.duplicates })}</p>}
      </Message>
      {reply.older && <Message tone="info"><p>{say("These are your most recent and most likely trades. Older ones keep arriving by themselves over the next hour. You can close this page.")}</p></Message>}
      {reply.leftOut && <Message tone="info"><p>{LEFT_OUT[reply.leftOut]?.()}</p></Message>}
      <Remarks reply={reply} />
      {first && <p className="text-sm">{gx("s2Text")}</p>}
      <div className="flex flex-wrap gap-3">
        {reviewable && <Button asChild><Link href={`/review${range || "?range=all"}`}>{first ? gx("s2Button") : say("Review these trades")}</Link></Button>}
        {changed && <Button asChild variant={reviewable ? "outline" : "default"}><Link href={`/trades${range}`}>{tx("view")}</Link></Button>}
        {money && <Button asChild variant="outline"><Link href="/cash-flow">{say("See your cash flow")}</Link></Button>}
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
        <p className="text-xs text-muted-foreground">{tx("dates")}: {spanDates(day(totals.from), day(totals.to))}</p>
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
              const cells = [t.lots ? sizeText(t.positionSize, t.lots) : amount(t.positionSize), amount(t.entryPrice), t.exitPrice === null ? "—" : amount(t.exitPrice), money(t.fees)];
              return (
                <TableRow key={i}>
                  <TableCell className="whitespace-nowrap text-xs"><bdi dir="ltr">{new Date(t.timestamp).toLocaleString("sv-SE").slice(0, 16)}</bdi></TableCell>
                  <TableCell className="font-medium whitespace-nowrap"><CoinLogo symbol={t.symbol} size={20} className="me-2" /><bdi dir="ltr">{t.symbol}</bdi></TableCell>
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

/** An invented report, made with mtReport in api-server/src/lib/example-forex.ts. It is only ever checked, never saved. */
const SAMPLE = "metatrader-5-report.html";

/** `mt`: for a MetaTrader report, with nothing to choose first. */
function FileImport({ mt }: { mt?: boolean }) {
  const tx = useImportText();
  const { lang } = useI18n();
  const queryClient = useQueryClient();
  const picker = useRef<HTMLInputElement>(null);
  const [source, setSource] = useState<{ name: string; text: string; sample?: boolean } | null>(null);
  const [choices, setChoices] = useState<Choices>(mt ? { exchange: "metatrader", instrumentType: "futures" } : { exchange: "binance", instrumentType: "spot" });
  const [pasting, setPasting] = useState(false);
  const [pasted, setPasted] = useState("");
  const [picked, setPicked] = useState<Record<string, string>>({});
  const [dragging, setDragging] = useState(false);
  const [readError, setReadError] = useState<ImportKey | null>(null);

  const send = (dryRun: boolean) => (v: { text: string; choices: Choices }) =>
    post("/api/trades/import", { csvData: v.text, dryRun, ...v.choices });
  /** Set when the menus were changed to match the file. */
  const [corrected, setCorrected] = useState(false);
  const check = useMutation({
    mutationFn: send(true),
    onSuccess: (r, v) => {
      const like = r.looksLike;
      if (!like || (v.choices.asChosen && like.exchange !== "metatrader") || (like.exchange === v.choices.exchange && (like.exchange === "metatrader" || like.market === v.choices.instrumentType))) return;
      // The server already read it this way: the menus follow, so saving uses the same choice.
      setChoices({ ...v.choices, exchange: like.exchange, instrumentType: like.market });
      setCorrected(true);
    },
  });
  const save = useMutation({ mutationFn: send(false), onSuccess: () => queryClient.invalidateQueries() });

  const start = (name: string, text: string, next = choices, sample = false) => {
    setSource({ name, text, sample });
    setChoices(next);
    setCorrected(false);
    save.reset();
    check.mutate({ text, choices: next });
  };
  const update = (patch: Partial<Choices>) => {
    const next = { ...choices, ...patch };
    if (source) start(source.name, source.text, next, source.sample);
    else setChoices(next);
  };
  /** A menu changed by hand while a file is open counts as the customer's own decision. */
  const pick = (patch: Partial<Choices>) => update({ ...patch, ...(source && { asChosen: true }) });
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
  const trySample = async () => {
    reset();
    try {
      const r = await fetch(`${import.meta.env.BASE_URL}samples/${SAMPLE}`);
      if (!r.ok) throw new Error(String(r.status));
      start(SAMPLE, await r.text(), choices, true);
    } catch { setReadError("failed"); }
  };
  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setDragging(false);
    void open(e.dataTransfer.files[0]);
  };

  const reply = check.data;
  const error = readError ?? (check.error ?? save.error as Error | null);
  const errorKey: ImportKey | null = !error ? null : typeof error === "string" ? error : error instanceof ImportError ? error.code : "failed";
  const like = reply?.looksLike;
  const likeName = like ? `${EXCHANGE_NAMES[like.exchange]}${like.exchange === "metatrader" ? "" : ` · ${tx(like.market)}`}` : "";
  const differs = !!like && !!choices.asChosen && (like.exchange !== choices.exchange || (like.exchange !== "metatrader" && like.market !== choices.instrumentType));
  const count = (reply?.imported ?? 0) + (reply?.updated ?? 0), mtMoney = reply?.metatrader;
  const ready = reply && !reply.problem && !reply.missing?.length && !reply.question;

  if (save.data) return <Finished reply={save.data} onAgain={reset} />;

  return (
    <div className="space-y-5">
      {!mt && <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label>{tx("exchange")}</Label>
          <Select value={choices.exchange} onValueChange={v => pick({ exchange: v as Choices["exchange"], timeZone: undefined, columns: undefined })}>
            <SelectTrigger data-testid="import-exchange"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="binance">Binance</SelectItem>
              <SelectItem value="bybit">Bybit</SelectItem>
              <SelectItem value="okx">OKX</SelectItem>
              <SelectItem value="bitget">Bitget</SelectItem>
              <SelectItem value="kucoin">KuCoin</SelectItem>
              <SelectItem value="metatrader">MetaTrader 4 / 5</SelectItem>
              <SelectItem value="manual">{tx("other")}</SelectItem>
            </SelectContent>
          </Select>
        </div>
        {choices.exchange === "metatrader" ? (
          <p className="text-xs text-muted-foreground self-end">{tx("mtHow")}</p>
        ) : <div className="space-y-2">
          <Label>{tx("market")}</Label>
          <Select value={choices.instrumentType} onValueChange={v => pick({ instrumentType: v as Choices["instrumentType"] })}>
            <SelectTrigger data-testid="import-market"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="spot">{tx("spot")}</SelectItem>
              <SelectItem value="futures">{tx("futures")}</SelectItem>
              <SelectItem value="options">{tx("options")}</SelectItem>
            </SelectContent>
          </Select>
        </div>}
      </div>}

      <input ref={picker} type="file" accept=".csv,.txt,.tsv,.htm,.html,text/csv,text/html" className="hidden" data-testid="import-file"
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
              {choices.exchange === "metatrader" ? <Button type="button" variant="ghost" onClick={() => void trySample()}>{say("Try it with a sample report")}</Button>
                : <Button type="button" variant="ghost" onClick={() => setPasting(p => !p)} aria-expanded={pasting}>{tx("orPaste")}</Button>}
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
          {corrected && like && <Message tone="info"><p>{say("This is a {name} file, so we read it that way.", { name: likeName })}</p></Message>}
          {differs && like && (
            <Message tone="error">
              <p>{say("This looks like a {name} file. Read any other way, its trades could be wrong.", { name: likeName })}</p>
              <Button type="button" size="sm" variant="outline" onClick={() => update({ exchange: like.exchange, instrumentType: like.market, asChosen: undefined })}>{say("Read it as {name}", { name: likeName })}</Button>
            </Message>
          )}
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
              ) : (myZone !== "UTC" || choices.exchange === "metatrader") && (
                <div className="flex flex-wrap items-center gap-3">
                  <Label className="text-sm">{tx("tzLabel")}</Label>
                  <Select value={["UTC", BROKER_ZONE].includes(reply.timeZone?.value ?? "") ? reply.timeZone!.value : myZone} onValueChange={v => update({ timeZone: v })}>
                    <SelectTrigger className="w-auto min-w-[200px]" data-testid="import-zone"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="UTC">UTC</SelectItem>
                      {choices.exchange === "metatrader" && <SelectItem value={BROKER_ZONE}>{tx("tzBroker")}</SelectItem>}
                      {myZone !== "UTC" && <SelectItem value={myZone}>{tx("tzMine", { v: `⁦${myZone}⁩` })}</SelectItem>}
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
              {mtMoney && <Message tone={mtMoney.balance ? "good" : "info"}><p>{mtMoney.balance ? say("Also read from this report: the balance of each day, deposits ({d}) and withdrawals ({w}).", { d: mtMoney.deposits, w: mtMoney.withdrawals })
                : say("This report doesn't tell your balance. Choose All History before you save it, and the balance of each day comes along.")}</p></Message>}
              <Remarks reply={reply} />
              {source?.sample ? (
                <Message tone="good">
                  <p>{say("This is a sample with invented trades, so it isn't saved. Your own report is read the same way.")}</p>
                  <Button type="button" size="sm" onClick={reset}>{say("Use my own report")}</Button>
                </Message>
              ) : (count > 0 || mtMoney?.balance) && (
                <Button type="button" className="w-full gap-2" disabled={save.isPending} data-testid="import-confirm"
                  onClick={() => save.mutate({ text: source!.text, choices })}>
                  {save.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
                  {save.isPending ? tx("importing") : count ? tx("import", { n: count }) : say("Save the balance and deposits")}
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

/** Binance's own names for what a key may do, for the ones we refuse. */
const PERMISSIONS: Record<string, string> = {
  enableWithdrawals: "Enable Withdrawals: off", enableInternalTransfer: "Enable Internal Transfer: off", permitsUniversalTransfer: "Permits Universal Transfer: off",
  enableSpotAndMarginTrading: "Enable Spot & Margin Trading: off", enableMargin: "Enable Margin: off", enableFixApiTrade: "FIX API trading: off", enableReading: "Enable Reading: on",
};

// ── connection ───────────────────────────────────────────────────────────────

function Connect({ exchange, onExchange }: { exchange: Connected; onExchange: (e: Connected) => void }) {
  const tx = useImportText();
  const queryClient = useQueryClient();
  const [typed, setForm] = useState({ instrumentType: "all", apiKey: "", apiSecret: "", passphrase: "", startDate: "", endDate: "", symbols: "" });
  const form = { ...typed, exchange };
  const set = (patch: Partial<typeof typed>) => setForm(f => ({ ...f, ...patch }));
  const links = useExchangeLinks();
  const canKeep = links.data?.available === true;
  const [wantKeep, setKeep] = useState(true);
  const keep = canKeep && wantKeep;
  const load = useMutation({
    // Kept: the server checks the key can only read, imports, then keeps reading new trades.
    mutationFn: () => post(keep ? "/api/exchange-links" : "/api/tba/import/exchange-api", form),
    onSuccess: () => {
      set({ apiKey: "", apiSecret: "", passphrase: "" }); // keys are not kept on the page either
      void queryClient.invalidateQueries();
      void queryClient.invalidateQueries({ queryKey: LINKS_KEY });
    },
  });
  const needsPass = ["okx", "bitget", "kucoin"].includes(form.exchange), name = EXCHANGE_NAMES[form.exchange as Choices["exchange"]];
  const ready = form.apiKey.trim().length >= 8 && form.apiSecret.trim().length >= 8 && (!needsPass || form.passphrase.trim().length > 0);

  if (load.data) return <Finished reply={load.data} onAgain={() => load.reset()} />;

  return (
    <form className="space-y-5" onSubmit={e => { e.preventDefault(); if (ready) load.mutate(); }}>
      <div className="space-y-2">
        <Label>{tx("apiExchange")}</Label>
        <div role="radiogroup" aria-label={tx("apiExchange")} className="flex flex-wrap gap-2">
          {CONNECTED.map(e => (
            <button key={e} type="button" role="radio" aria-checked={exchange === e} onClick={() => { onExchange(e); load.reset(); }}
              className={cn("rounded-md border px-3.5 py-1.5 text-sm transition-colors", exchange === e ? "border-primary bg-primary/10 font-semibold text-foreground" : "border-border text-muted-foreground hover:text-foreground")}>{WAYS[e].name}</button>
          ))}
        </div>
      </div>
      <KeyPromise exchange={exchange} />
      {(["apiKey", "apiSecret"] as const).map(name => (
        <div key={name} className="space-y-2">
          <Label htmlFor={name}>{tx(name === "apiKey" ? "key" : "secret")}</Label>
          <Input id={name} dir="ltr" type="password" autoComplete="off" value={form[name]} onChange={e => set({ [name]: e.target.value })} />
        </div>
      ))}
      {needsPass && (
        <div className="space-y-2">
          <Label htmlFor="passphrase">{say("Passphrase")}</Label>
          <Input id="passphrase" dir="ltr" type="password" autoComplete="off" value={form.passphrase} onChange={e => set({ passphrase: e.target.value })} />
          <p className="text-xs text-muted-foreground">{form.exchange === "kucoin" ? say("The passphrase you chose when you made this key on KuCoin. Tick only General for the key: it can read and nothing else.")
            : say("The passphrase you chose when you made this key on {name}. Give the key read rights only.", { name })}</p>
        </div>
      )}
      <div className="flex items-start gap-3 rounded-lg border border-border p-3">
        <Checkbox id="keep" checked={keep} disabled={!canKeep} onCheckedChange={v => setKeep(v === true)} className="mt-0.5" />
        <div className="space-y-1">
          <Label htmlFor="keep" className={cn(!canKeep && "text-muted-foreground")}>{tx("keep")}</Label>
          <p className="text-xs text-muted-foreground">{tx(canKeep ? "keepHint" : "keepOff")}</p>
        </div>
      </div>
      <details className="rounded-lg border border-border p-3">
        <summary className="cursor-pointer text-sm font-medium">{say("More choices")} <span className="ms-1 text-xs font-normal text-muted-foreground">{say("Market, pairs and dates. Most people leave these as they are.")}</span></summary>
        <div className="space-y-4 pt-4">
          <div className="space-y-2">
            <Label>{tx("market")}</Label>
            <Select value={form.instrumentType} onValueChange={instrumentType => set({ instrumentType })}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{say("Everything the key can read")}</SelectItem>
                <SelectItem value="spot">{tx("spot")}</SelectItem>
                <SelectItem value="futures">{tx("futures")}</SelectItem>
              </SelectContent>
            </Select>
          </div>
        <div className="space-y-2">
          <Label htmlFor="symbols">{tx("symbols")} <span className="text-xs text-muted-foreground">({tx("optional")})</span></Label>
          <Input id="symbols" dir="ltr" value={form.symbols} onChange={e => set({ symbols: e.target.value })} placeholder="BTCUSDT, ETHUSDT" />
          <p className="text-xs text-muted-foreground">{form.exchange === "binance" ? say("Leave empty and we look through every pair, whatever it is priced in, your Convert trades and COIN-M. Type pairs only to read nothing else.") : form.exchange === "okx" || form.exchange === "kucoin" ? say("Leave empty and we read every pair, and look for older trades by ourselves. Type pairs only to read nothing else.") : tx("symbolsBybit")}</p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          {/* Kept connections read up to now, so they have a start date only. */}
          {(keep ? (["startDate"] as const) : (["startDate", "endDate"] as const)).map(name => (
            <div key={name} className="space-y-2">
              <Label htmlFor={name}>{tx(name === "startDate" ? "from" : "to")} <span className="text-xs text-muted-foreground">({tx("optional")})</span></Label>
              <Input id={name} type="date" value={form[name]} onChange={e => set({ [name]: e.target.value })} />
            </div>
          ))}
        </div>
        </div>
      </details>
      {load.error && <Message tone="error"><p>{tx(load.error instanceof ImportError ? load.error.code : "failed")}</p>
        {load.error instanceof ImportError && load.error.problems.length > 0 && <p>{form.exchange === "binance" ? say("On Binance, change this for the key:") : say("On {name}, take this away from the key:", { name })} <b><bdi>{listed(load.error.problems.map(p => PERMISSIONS[p] ?? p))}</bdi></b></p>}
        {load.error instanceof ImportError && load.error.code === "bad_key" && links.data?.address && <p>{say("If the key is limited to certain IP addresses, this one must be in the list:")} <b><bdi dir="ltr">{links.data.address}</bdi></b></p>}
      </Message>}
      <div className="space-y-2">
        <Button type="submit" className="w-full gap-2" disabled={!ready || load.isPending}>
          {load.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Link2 className="h-4 w-4" />}
          {tx(load.isPending ? "connecting" : keep ? "connectKeep" : "connect")}
        </Button>
        {!ready && <p className="text-center text-xs text-muted-foreground">{tx("required")}</p>}
      </div>
    </form>
  );
}

// ── page ─────────────────────────────────────────────────────────────────────

type Way = "file" | "api" | "mt";
const way = oneOf<Way>(["api", "mt", "file"]);

/** The ways to bring trades in. A button on your own account; in the example it only tells. */
function WayCard({ k, on, onClick }: { k: Way; on?: boolean; onClick?: () => void }) {
  const tx = useImportText(), Icon = k === "api" ? Link2 : k === "mt" ? CandlestickChart : FileUp;
  const inside = (
    <>
      <span className={cn("grid h-10 w-10 shrink-0 place-items-center rounded-lg", on ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground")}><Icon className="h-5 w-5" /></span>
      <span className="min-w-0 flex-1 space-y-0.5">
        <span className="flex flex-wrap items-center gap-2 font-semibold">{k === "mt" ? <bdi>MetaTrader 4 / 5</bdi> : tx(k === "api" ? "tabApi" : "tabFile")}{k === "api" && <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[11px] font-medium text-primary">{say("Easiest")}</span>}</span>
        <span className="block text-sm text-muted-foreground">{k === "api" ? say("New trades arrive by themselves, with a key that can only read.") : k === "mt" ? say("Every trade by itself with a small free add-on, or a report once.") : say("You check the trades before anything is saved.")}</span>
        <span className="block text-xs text-muted-foreground"><bdi>{k === "api" ? CONNECTED.map(e => WAYS[e].name).join(" · ") : k === "mt" ? `${say("Forex")} · ${say("Gold")} · ${say("Indices")}` : `${say("Any exchange")} · ${say("Spreadsheet")}`}</bdi></span>
      </span>
      {onClick && <ChevronDown aria-hidden className={cn("mt-1 h-4 w-4 shrink-0 text-muted-foreground transition-transform", on && "rotate-180")} />}
    </>
  );
  const box = "flex items-start gap-3 rounded-xl border p-4 text-start";
  return onClick
    ? <button type="button" aria-expanded={!!on} onClick={onClick} className={cn(box, "transition-colors", on ? "border-primary bg-primary/5 ring-1 ring-primary" : "border-border bg-card hover:border-primary/50")}>{inside}</button>
    : <div className={cn(box, "border-border bg-card")}>{inside}</div>;
}

/** The form for one way, and beside it how to get what it asks for. */
function AddForm({ by }: { by: Way }) {
  const tx = useImportText(), [exchange, setExchange] = useState<Connected>("binance"), [report, setReport] = useState(false);
  if (by === "mt" && !report) return (
    <div className="grid items-start gap-3 xl:grid-cols-[minmax(0,1fr)_19rem]">
      <Panel title={say("Connect your MetaTrader")} note={say("Your trades, open results and balance arrive by themselves.")}><MetaTraderLive onReport={() => setReport(true)} /></Panel>
      <div className="space-y-3">
        <Panel title={say("Why it is safe")}><MetaTraderSafe /></Panel>
        <Panel title={say("Rather not install anything?")} note={say("Send the report MetaTrader saves for you, whenever you like.")}><Button type="button" variant="outline" size="sm" className="gap-2" data-testid="mt-report" onClick={() => setReport(true)}><FileUp className="h-4 w-4" />{say("Send a report")}</Button></Panel>
      </div>
    </div>
  );
  return (
    <div className="grid items-start gap-3 xl:grid-cols-[minmax(0,1fr)_19rem]">
      <Panel title={by === "api" ? tx("apiTitle") : by === "mt" ? say("Your MetaTrader report") : tx("tabFile")} note={by === "api" ? tx("apiDesc") : by === "mt" ? say("You check the trades before anything is saved.") : undefined}>
        {by !== "api" ? <FileImport mt={by === "mt"} /> : <Connect exchange={exchange} onExchange={setExchange} />}
      </Panel>
      {by === "mt" ? (
        <Panel title={say("How to get the report")}>
          <MetaTraderSteps className="text-sm" last={say("Upload that file here.")} />
          <Button type="button" variant="outline" size="sm" className="mt-4 gap-2" onClick={() => setReport(false)}><Link2 className="h-4 w-4" />{say("Connect it live instead")}</Button>
        </Panel>
      ) : by === "file" ? (
        <Panel title={tx("helpTitle")}>
          <div className="space-y-5 text-sm text-muted-foreground">
            <ol className="list-decimal space-y-2 ps-5">
              <li className="space-y-2"><p>{tx("help1")}</p><ExportHelp /></li><li>{tx("help2")}</li><li>{tx("help3")}</li>
            </ol>
            <div className="space-y-2 border-t border-border pt-4">
              <p className="font-medium text-foreground">{tx("templateTitle")}</p>
              <p>{tx("templateText")} {tx("templateHint")}</p>
              <Button type="button" variant="outline" size="sm" className="gap-2" onClick={downloadTemplate}><Download className="h-4 w-4" />{tx("template")}</Button>
            </div>
          </div>
        </Panel>
      ) : (
        <Panel title={say("How to make the key on {name}", { name: WAYS[exchange].name })}>
          <div className="space-y-4 text-sm text-muted-foreground">
            <KeySteps exchange={exchange} />
            <div className="space-y-1.5 border-t border-border pt-3"><p className="flex items-center gap-2 font-medium text-foreground"><ShieldCheck className="h-4 w-4 shrink-0 text-primary" />{tx("safeTitle")}</p><p>{tx("safeText")}</p></div>
          </div>
        </Panel>
      )}
    </div>
  );
}

/** Someone with trades sees first where they come from, and adds more when they want to; someone new starts with adding. */
export default function Import() {
  const tx = useImportText(), form = useRef<HTMLDivElement>(null);
  // A link can ask for one of the two; otherwise the one used last, and connecting for whoever is new.
  const asked = way(new URLSearchParams(useSearch()).get("way"));
  const [last, setLast] = useKept<Way>("tb_import_way", asked ?? "api", way);
  const health = useDataHealth(), links = useExchangeLinks();
  const known = (!!health.data || health.isError) && (inExample || !!links.data || links.isError);
  const has = (health.data?.trades ?? 0) > 0 || (links.data?.links.length ?? 0) > 0;
  // Decided once, so the page does not turn around under the message that the first trades are in.
  const [began, setBegan] = useState<"new" | "has" | null>(null), [open, setOpen] = useState<Way | null>(asked);
  useEffect(() => { if (began || !known) return; setBegan(has ? "has" : "new"); if (!has) setOpen(o => o ?? last); }, [began, known, has, last]);
  const go = (to: Way) => { setOpen(to); setLast(to); requestAnimationFrame(() => form.current?.scrollIntoView({ behavior: "smooth", block: "start" })); };
  useEffect(() => { if (asked && began === "has") go(asked); else if (asked) setOpen(asked); }, [asked, began]); // eslint-disable-line react-hooks/exhaustive-deps

  const sources = has && (
    <div className="grid items-start gap-3 xl:grid-cols-[minmax(0,1fr)_19rem]">
      <TradeSources onFile={inExample ? undefined : () => go("file")} />
      <aside className="min-w-0"><IsItComplete /></aside>
    </div>
  );
  // On a phone the form opens below the other ways, out of sight, so go to it.
  const pick = (k: Way) => { if (window.innerWidth < 768 && !(open === k && began === "has")) return go(k); setLast(k); setOpen(o => (o === k && began === "has" ? null : k)); };
  return (
    <div className="space-y-3 pb-10">
      <MyDataHead question={tx("subtitle")} />
      {!began ? <Skeleton className="h-72 rounded-xl" /> : (
        <>
          {began === "has" && sources}
          <div ref={form} className="scroll-mt-16 space-y-3">
            {inExample ? (
              <>
              {exampleKind === "mt" && <Panel title={say("How to bring in your MetaTrader trades")} aside={<OwnTrades />}><MetaTraderSteps className="text-sm" last={say("On your own account, upload that file here. You see your trades before anything is saved.")} /></Panel>}
              <Panel title={say("Bring in your own trades")} note={say("On your own account you connect an exchange or upload a file here. The example has its own, invented trades.")} aside={exampleKind === "mt" ? undefined : <OwnTrades />}>
                <div className="grid gap-3 lg:grid-cols-3"><WayCard k="api" /><WayCard k="mt" /><WayCard k="file" /></div>
              </Panel>
              </>
            ) : (
              <>
                {began === "has" && <h2 className="px-1 pt-2 font-semibold">{say("Bring in more trades")}</h2>}
                <div className="grid gap-3 lg:grid-cols-3">{(["api", "mt", "file"] as const).map(k => <WayCard key={k} k={k} on={open === k} onClick={() => pick(k)} />)}</div>
                {open && <AddForm key={open} by={open} />}
              </>
            )}
          </div>
          {began === "new" && sources}
        </>
      )}
    </div>
  );
}
