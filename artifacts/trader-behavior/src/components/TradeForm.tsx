import { moneyTone } from "@/components/Amount";
import { useEffect, useId, useState, type ReactNode } from "react";
import { format } from "date-fns";
import { displayCurrency, dollars } from "@/lib/currency";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Pencil, Trash2 } from "lucide-react";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { useI18n } from "@/lib/i18n";
import { useTradeFormText, type TradeFormKey } from "@/lib/trade-form-text";
import { cn } from "@/lib/utils";

/** A trade as the trades list gives it; only the fields the form needs. */
export interface EditableTrade {
  id: number; timestamp: string; closedAt: string | null; exchange: string; instrumentType: string;
  symbol: string; direction: string; positionSize: number; entryPrice: number; exitPrice: number | null;
  fees: number; realizedPnl?: number | null; leverage: number; remarks: string | null;
}

interface Draft {
  exchange: string; market: "spot" | "futures"; side: "long" | "short"; symbol: string;
  opened: string; quantity: string; entry: string; leverage: string;
  stillOpen: boolean; closed: string; exit: string; fees: string; own: string; notes: string;
}
type Errors = Partial<Record<keyof Draft, TradeFormKey>>;

const LOCAL = "yyyy-MM-dd'T'HH:mm";
const LONG = ["buy", "long", "open_long"];
const EXCHANGES = ["binance", "bybit", "okx", "bitget", "kucoin", "manual"] as const;
const SYMBOL = /^[A-Za-z0-9][A-Za-z0-9._\-/ ]*$/;

/**
 * A number as people type it: Arabic digits, "٫" or a comma as the decimal mark, commas between
 * thousands. Empty text is null; text that is not a number is NaN.
 */
export function readAmount(raw: string): number | null {
  let s = raw.trim()
    .replace(/[٠-٩]/g, d => String(d.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, d => String(d.charCodeAt(0) - 0x06f0))
    .replace(/٫/g, ".").replace(/[٬\s]/g, "");
  if (!s) return null;
  if (s.includes(".")) s = s.replace(/,/g, "");
  else if (/^-?\d+,\d{1,2}$|^-?\d+,\d{4,}$/.test(s)) s = s.replace(",", "."); // 1,5 or 0,00012
  else s = s.replace(/,/g, ""); // 1,000
  return /^-?(\d+\.?\d*|\.\d+)$/.test(s) ? Number(s) : NaN;
}

function draftFrom(t?: EditableTrade): Draft {
  if (!t) {
    return { exchange: "binance", market: "futures", side: "long", symbol: "", opened: "", quantity: "", entry: "",
      leverage: "1", stillOpen: false, closed: "", exit: "", fees: "", own: "", notes: "" };
  }
  const side = LONG.includes(t.direction) ? "long" : "short";
  const fromPrices = t.exitPrice != null ? (side === "long" ? 1 : -1) * (t.exitPrice - t.entryPrice) * t.positionSize : null;
  const own = t.realizedPnl != null && (fromPrices == null || Math.abs(t.realizedPnl - fromPrices) > 1e-6) ? String(t.realizedPnl) : "";
  const isOpen = t.closedAt == null;
  return {
    exchange: (EXCHANGES as readonly string[]).includes(t.exchange) ? t.exchange : "manual",
    market: t.instrumentType === "spot" ? "spot" : "futures", side, symbol: t.symbol,
    opened: format(new Date(t.timestamp), LOCAL), quantity: String(t.positionSize), entry: String(t.entryPrice),
    leverage: String(t.leverage ?? 1), stillOpen: isOpen,
    closed: t.closedAt ? format(new Date(t.closedAt), LOCAL) : "", exit: t.exitPrice != null ? String(t.exitPrice) : "",
    fees: t.fees ? String(t.fees) : "", own: isOpen ? "" : own, notes: t.remarks ?? "",
  };
}

/** Checks the draft the way the server does (api-python/traderboard/typed_trades.py) and builds the request. */
function check(d: Draft, now: Date) {
  const e: Errors = {};
  const spot = d.market === "spot";
  const amount = (key: "quantity" | "entry" | "exit", value: string) => {
    const n = readAmount(value);
    if (n == null) e[key] = "required";
    else if (Number.isNaN(n)) e[key] = "number";
    else if (n <= 0) e[key] = "positive";
    return n;
  };
  const moment = (key: "opened" | "closed", value: string) => {
    if (!value) { e[key] = "required"; return null; }
    const when = new Date(value);
    if (Number.isNaN(when.getTime())) e[key] = "required";
    else if (when.getTime() > now.getTime() + 5 * 60_000) e[key] = "future";
    else if (when.getFullYear() < 2009) e[key] = "tooOld";
    return when;
  };

  const symbol = d.symbol.trim();
  if (!symbol) e.symbol = "required";
  else if (!SYMBOL.test(symbol) || symbol.length > 30) e.symbol = "badSymbol";
  const opened = moment("opened", d.opened);
  const quantity = amount("quantity", d.quantity);
  const entry = amount("entry", d.entry);
  let leverage = 1;
  if (!spot) {
    const n = readAmount(d.leverage);
    if (n == null) e.leverage = "required";
    else if (Number.isNaN(n)) e.leverage = "number";
    else if (n < 1 || n > 500) e.leverage = "leverageRange";
    else leverage = n;
  }
  let closed: Date | null = null, exit: number | null = null, own: number | null = null;
  if (!d.stillOpen) {
    closed = moment("closed", d.closed);
    if (closed && opened && !e.closed && !e.opened && closed <= opened) e.closed = "closeBeforeOpen";
    exit = amount("exit", d.exit);
    own = readAmount(d.own);
    if (own != null && Number.isNaN(own)) e.own = "number";
  }
  const fees = readAmount(d.fees) ?? 0;
  if (Number.isNaN(fees)) e.fees = "number";
  else if (fees < 0) e.fees = "notNegative";

  if (Object.keys(e).length > 0) return { errors: e, body: null };
  return {
    errors: e,
    body: {
      exchange: d.exchange, market: d.market, side: spot ? "long" : d.side, symbol,
      openedAt: opened!.toISOString(), quantity, entryPrice: entry, leverage,
      closedAt: closed?.toISOString() ?? null, exitPrice: exit, fees, pnl: own,
      notes: d.notes.trim() || null,
    },
  };
}

/** Where a problem the server found belongs on the form. */
const PROBLEM_FIELD: Record<string, [keyof Draft, TradeFormKey]> = {
  symbol: ["symbol", "badSymbol"], future: ["opened", "future"], tooOld: ["opened", "tooOld"],
  closeBeforeOpen: ["closed", "closeBeforeOpen"], closeMissing: ["closed", "required"], exitMissing: ["exit", "required"],
  spotShort: ["side", "failed"], spotLeverage: ["leverage", "leverageRange"], pnlOpen: ["own", "failed"],
};

class SaveError extends Error {
  constructor(readonly status: number, readonly problems: string[]) { super(`Request failed (${status})`); }
}

const money = (n: number) =>
  (t => (n < 0 ? `(${t})` : t))(dollars(Math.abs(n).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }))); // entered in dollars

function Field({ id, label, hint, error, className, children }: {
  id: string; label: string; hint?: string; error?: string; className?: string; children: ReactNode;
}) {
  return (
    <div className={cn("min-w-0 space-y-1.5", className)}>
      <Label htmlFor={id}>{label}</Label>
      {children}
      {error ? <p id={`${id}-msg`} role="alert" className="text-xs text-destructive">{error}</p>
        : hint ? <p id={`${id}-msg`} className="text-xs text-muted-foreground">{hint}</p> : null}
    </div>
  );
}

/**
 * Adds a trade, or changes one that was added by hand (`trade`). `onSaved` gets the opening
 * time, so the list can widen its dates to show the trade.
 */
export function TradeForm({ open, onOpenChange, trade, onSaved }: {
  open: boolean; onOpenChange: (open: boolean) => void; trade?: EditableTrade; onSaved?: (openedAt: Date) => void;
}) {
  const tx = useTradeFormText();
  const { dir } = useI18n();
  const { toast } = useToast();
  const qc = useQueryClient();
  const uid = useId();
  const [d, setD] = useState<Draft>(() => draftFrom(trade));
  const [errors, setErrors] = useState<Errors>({});
  // Lists may show another currency; an edit always starts from the stored dollars, so saving never stores converted numbers.
  const [ready, setReady] = useState(true);
  useEffect(() => {
    if (!open) return;
    setD(draftFrom(trade)); setErrors({});
    if (!trade || displayCurrency() === "USD") { setReady(true); return; }
    setReady(false);
    let live = true;
    fetch(`/api/trades/${trade.id}`, { headers: { "x-dollars": "1" } })
      .then(r => (r.ok ? r.json() : Promise.reject()))
      .then((raw: EditableTrade) => { if (live) { setD(draftFrom(raw)); setReady(true); } })
      .catch(() => { if (live) onOpenChange(false); });
    return () => { live = false; };
  }, [open, trade]); // eslint-disable-line react-hooks/exhaustive-deps

  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => {
    setD(prev => ({ ...prev, [key]: value }));
    setErrors(prev => ({ ...prev, [key]: undefined }));
  };

  const save = useMutation({
    mutationFn: async (body: object) => {
      const r = await fetch(trade ? `/api/trades/${trade.id}` : "/api/trades", {
        method: trade ? "PUT" : "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body),
      });
      if (!r.ok) {
        const answer = await r.json().catch(() => ({}));
        throw new SaveError(r.status, Array.isArray(answer.problems) ? answer.problems : []);
      }
      return r.json() as Promise<{ timestamp: string }>;
    },
    onSuccess: saved => {
      qc.invalidateQueries();
      toast({ title: tx(trade ? "changed" : "saved") });
      onOpenChange(false);
      onSaved?.(new Date(saved.timestamp));
    },
    onError: err => {
      if (err instanceof SaveError && err.status === 404) {
        qc.invalidateQueries();
        toast({ title: tx("gone"), variant: "destructive" });
        onOpenChange(false);
        return;
      }
      const found: Errors = {};
      if (err instanceof SaveError) for (const p of err.problems) if (PROBLEM_FIELD[p]) found[PROBLEM_FIELD[p][0]] = PROBLEM_FIELD[p][1];
      setErrors(found);
      toast({ title: tx("failed"), variant: "destructive" });
    },
  });

  const submit = (ev: React.FormEvent) => {
    ev.preventDefault();
    const { errors: found, body } = check(d, new Date());
    setErrors(found);
    if (body) save.mutate(body);
    else document.getElementById(`${uid}-${Object.keys(found)[0]}`)?.focus();
  };

  const spot = d.market === "spot";
  const id = (key: keyof Draft) => `${uid}-${key}`;
  const err = (key: keyof Draft) => (errors[key] ? tx(errors[key]!) : undefined);
  const aria = (key: keyof Draft) => ({ id: id(key), "aria-invalid": !!errors[key] || undefined, "aria-describedby": `${id(key)}-msg` });
  const numeric = "tabular-nums rtl:text-right";

  // What the trade made, worked out as the customer types.
  const qty = readAmount(d.quantity), entry = readAmount(d.entry), exit = readAmount(d.exit);
  const own = readAmount(d.own), fees = readAmount(d.fees) ?? 0;
  const good = (n: number | null): n is number => n != null && Number.isFinite(n);
  const fromPrices = !d.stillOpen && good(qty) && good(entry) && good(exit) && qty > 0
    ? (spot || d.side === "long" ? 1 : -1) * (exit - entry) * qty : null;
  const gross = good(own) ? own : fromPrices;
  const net = gross != null && good(fees) ? gross - fees : null;
  const nowLocal = format(new Date(), LOCAL);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent dir={dir} closeLabel={tx("close")} className="max-h-[92dvh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{tx(trade ? "editTitle" : "addTitle")}</DialogTitle>
          <DialogDescription>{tx("intro")}</DialogDescription>
        </DialogHeader>
        <form noValidate onSubmit={submit} className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field id={id("exchange")} label={tx("exchange")}>
              <Select value={d.exchange} onValueChange={v => set("exchange", v)}>
                <SelectTrigger id={id("exchange")}><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="binance">Binance</SelectItem>
                  <SelectItem value="bybit">Bybit</SelectItem>
                  <SelectItem value="okx">OKX</SelectItem>
                  <SelectItem value="bitget">Bitget</SelectItem>
                  <SelectItem value="kucoin">KuCoin</SelectItem>
                  <SelectItem value="manual">{tx("other")}</SelectItem>
                </SelectContent>
              </Select>
            </Field>
            <Field id={id("symbol")} label={tx("symbol")} hint={tx("symbolHint")} error={err("symbol")}>
              <Input {...aria("symbol")} dir="ltr" autoComplete="off" autoCapitalize="characters" spellCheck={false}
                placeholder="BTCUSDT" maxLength={30} className="uppercase rtl:text-right" value={d.symbol} onChange={e => set("symbol", e.target.value)} />
            </Field>
            <Field id={id("market")} label={tx("market")}>
              <Select value={d.market} onValueChange={v => { set("market", v as Draft["market"]); if (v === "spot") { set("side", "long"); set("leverage", "1"); } }}>
                <SelectTrigger id={id("market")}><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="futures">{tx("futures")}</SelectItem>
                  <SelectItem value="spot">{tx("spot")}</SelectItem>
                </SelectContent>
              </Select>
            </Field>
            {!spot && (
              <Field id={id("side")} label={tx("side")} error={err("side")}>
                <Select value={d.side} onValueChange={v => set("side", v as Draft["side"])}>
                  <SelectTrigger id={id("side")}><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="long">{tx("long")}</SelectItem>
                    <SelectItem value="short">{tx("short")}</SelectItem>
                  </SelectContent>
                </Select>
              </Field>
            )}
            <Field id={id("opened")} label={tx("opened")} error={err("opened")}>
              <Input {...aria("opened")} type="datetime-local" dir="ltr" max={nowLocal} className="rtl:text-right" value={d.opened} onChange={e => set("opened", e.target.value)} />
            </Field>
            <Field id={id("entry")} label={tx("entry")} error={err("entry")}>
              <Input {...aria("entry")} inputMode="decimal" dir="ltr" autoComplete="off" className={numeric} value={d.entry} onChange={e => set("entry", e.target.value)} />
            </Field>
            <Field id={id("quantity")} label={tx("quantity")} hint={tx("quantityHint")} error={err("quantity")}>
              <Input {...aria("quantity")} inputMode="decimal" dir="ltr" autoComplete="off" className={numeric} value={d.quantity} onChange={e => set("quantity", e.target.value)} />
            </Field>
            {!spot && (
              <Field id={id("leverage")} label={tx("leverage")} error={err("leverage")}>
                <Input {...aria("leverage")} inputMode="decimal" dir="ltr" autoComplete="off" className={numeric} value={d.leverage} onChange={e => set("leverage", e.target.value)} />
              </Field>
            )}
          </div>

          <label className="flex w-fit cursor-pointer items-center gap-2 text-sm font-medium">
            <Checkbox checked={d.stillOpen} onCheckedChange={v => set("stillOpen", v === true)} />
            {tx("stillOpen")}
          </label>

          {!d.stillOpen && (
            <div className="grid gap-4 sm:grid-cols-2">
              <Field id={id("closed")} label={tx("closed")} error={err("closed")}>
                <Input {...aria("closed")} type="datetime-local" dir="ltr" min={d.opened || undefined} max={nowLocal} className="rtl:text-right" value={d.closed} onChange={e => set("closed", e.target.value)} />
              </Field>
              <Field id={id("exit")} label={tx("exit")} error={err("exit")}>
                <Input {...aria("exit")} inputMode="decimal" dir="ltr" autoComplete="off" className={numeric} value={d.exit} onChange={e => set("exit", e.target.value)} />
              </Field>
              <Field id={id("own")} label={tx("ownResult")} hint={tx("ownResultHint")} error={err("own")}>
                <Input {...aria("own")} inputMode="decimal" dir="ltr" autoComplete="off" className={numeric}
                  placeholder={fromPrices != null ? money(fromPrices) : undefined} value={d.own} onChange={e => set("own", e.target.value)} />
              </Field>
              <Field id={id("fees")} label={tx("fees")} hint={tx("feesHint")} error={err("fees")}>
                <Input {...aria("fees")} inputMode="decimal" dir="ltr" autoComplete="off" placeholder="0" className={numeric} value={d.fees} onChange={e => set("fees", e.target.value)} />
              </Field>
            </div>
          )}
          {d.stillOpen && (
            <Field id={id("fees")} label={tx("fees")} hint={tx("feesHint")} error={err("fees")} className="sm:w-1/2 sm:pe-2">
              <Input {...aria("fees")} inputMode="decimal" dir="ltr" autoComplete="off" placeholder="0" className={numeric} value={d.fees} onChange={e => set("fees", e.target.value)} />
            </Field>
          )}

          {!d.stillOpen && gross != null && (
            <dl aria-live="polite" className="grid gap-1 rounded-lg border border-border bg-muted/40 p-3 text-sm">
              {fromPrices != null && (
                <div className="flex justify-between gap-3">
                  <dt className="text-muted-foreground">{tx("fromPrices")}</dt>
                  <dd><bdi dir="ltr" className={cn("tabular-nums", moneyTone(fromPrices))}>{money(Math.abs(fromPrices))}</bdi></dd>
                </div>
              )}
              {net != null && (
                <div className="flex justify-between gap-3 font-medium">
                  <dt>{tx("afterFees")}</dt>
                  <dd><bdi dir="ltr" className={cn("tabular-nums", net > 0 ? "text-green-600 dark:text-green-400" : net < 0 ? "text-red-600 dark:text-red-400" : "")}>{money(Math.abs(net))}</bdi></dd>
                </div>
              )}
            </dl>
          )}

          <Field id={id("notes")} label={tx("notes")} hint={tx("notesHint")}>
            <Textarea id={id("notes")} aria-describedby={`${id("notes")}-msg`} rows={2} maxLength={1000} value={d.notes} onChange={e => set("notes", e.target.value)} />
          </Field>

          {!trade && <p className="text-xs text-muted-foreground">{tx("twice")}</p>}

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>{tx("cancel")}</Button>
            <Button type="submit" disabled={save.isPending || !ready}>{tx(save.isPending ? "saving" : "save")}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** Pencil and bin for a trade added by hand. */
export function TradeActions({ trade, onEdit }: { trade: EditableTrade; onEdit: (t: EditableTrade) => void }) {
  const tx = useTradeFormText();
  const { dir } = useI18n();
  const { toast } = useToast();
  const qc = useQueryClient();
  const remove = useMutation({
    mutationFn: async () => {
      const r = await fetch(`/api/trades/${trade.id}`, { method: "DELETE" });
      if (!r.ok && r.status !== 404) throw new Error(`Request failed (${r.status})`);
    },
    onSuccess: () => { qc.invalidateQueries(); toast({ title: tx("deleted") }); },
    onError: () => toast({ title: tx("failed"), variant: "destructive" }),
  });
  return (
    <div className="flex items-center justify-end gap-0.5">
      <Button type="button" variant="ghost" size="icon" className="h-8 w-8" title={tx("edit")} aria-label={tx("edit")} onClick={() => onEdit(trade)}>
        <Pencil className="h-3.5 w-3.5" />
      </Button>
      <AlertDialog>
        <AlertDialogTrigger asChild>
          <Button type="button" variant="ghost" size="icon" className="h-8 w-8 text-muted-foreground hover:text-destructive" title={tx("delete")} aria-label={tx("delete")} disabled={remove.isPending}>
            <Trash2 className="h-3.5 w-3.5" />
          </Button>
        </AlertDialogTrigger>
        <AlertDialogContent dir={dir}>
          <AlertDialogHeader>
            <AlertDialogTitle>{tx("deleteTitle")}</AlertDialogTitle>
            <AlertDialogDescription>
              <bdi dir="ltr">{trade.symbol} {format(new Date(trade.timestamp), "yyyy-MM-dd HH:mm")}</bdi>. {tx("deleteText")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{tx("cancel")}</AlertDialogCancel>
            <AlertDialogAction className="bg-destructive text-destructive-foreground hover:bg-destructive/90" onClick={() => remove.mutate()}>{tx("delete")}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
