import { useEffect, useState, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, AlertCircle, Clock, Loader2, RefreshCw, Unlink } from "lucide-react";
import { Button } from "@/components/ui/button";
import { inExample } from "@/lib/example";
import { useImportText, type ImportKey } from "@/lib/import-text";
import { say } from "@/lib/say";
import { cn } from "@/lib/utils";

/** What GET /api/exchange-links answers (api-server routes/exchange-links.ts). */
export interface ExchangeLinkView {
  id: number; exchange: string; market: string; keyEnd: string; symbols: string; status: string;
  lastOkAt: string | null; lastTryAt: string | null; lastAdded: number; createdAt: string;
  /** Set while older trades are still being collected; the percentage only for spot pairs. */
  older: { percent: number | null; waitsUntil?: string; /** OKX: history files, one for each quarter. */ files?: { read: number; total: number } } | null;
  /** MetaTrader: the accounts that send with this code. */
  accounts?: { login: string; at: string }[];
}
export interface ExchangeLinks { available: boolean; links: ExchangeLinkView[]; /** The address our requests come from, for keys limited to certain addresses. */ address: string | null }

export const LINKS_KEY = ["exchange-links"];

export function useExchangeLinks(every = 60_000) {
  return useQuery<ExchangeLinks>({
    queryKey: LINKS_KEY,
    queryFn: async () => {
      const r = await fetch("/api/exchange-links");
      if (!r.ok) throw new Error(String(r.status));
      return r.json();
    },
    refetchInterval: every,
    enabled: !inExample, // its trades are invented, nothing is connected
  });
}

const NAMES: Record<string, string> = { binance: "Binance", bybit: "Bybit", okx: "OKX", bitget: "Bitget", kucoin: "KuCoin", metatrader: "MetaTrader" };
/** An open MetaTrader is heard at least once a minute. */
const SILENT_MS = 5 * 60_000;
const PROBLEMS = ["bad_key", "not_read_only", "reconnect", "needs_futures"];

/** "just now", "5 min ago"… in the customer's language. */
export function useAgo() {
  const tx = useImportText();
  const [, tick] = useState(0);
  useEffect(() => {
    const id = setInterval(() => tick(n => n + 1), 30_000);
    return () => clearInterval(id);
  }, []);
  return (iso: string) => {
    const min = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 60_000));
    if (min < 1) return tx("justNow");
    if (min < 60) return tx("minAgo", { n: min });
    if (min < 48 * 60) return tx("hoursAgo", { n: Math.floor(min / 60) });
    return tx("daysAgo", { n: Math.floor(min / 1440) });
  };
}

/** One connection in the list of sources: how it is doing, what it brought (`children`) and its two buttons. */
export function ExchangeLinkRow({ link, address, children }: { link: ExchangeLinkView; address: string | null; children?: ReactNode }) {
  const tx = useImportText();
  const ago = useAgo();
  const qc = useQueryClient();
  const refresh = () => qc.invalidateQueries();
  const check = useMutation({
    mutationFn: async () => {
      const r = await fetch(`/api/exchange-links/${link.id}/sync`, { method: "POST" });
      if (!r.ok) throw new Error(String(r.status));
    },
    onSettled: refresh,
  });
  const remove = useMutation({
    mutationFn: async () => {
      const r = await fetch(`/api/exchange-links/${link.id}`, { method: "DELETE" });
      if (!r.ok) throw new Error(String(r.status));
    },
    onSettled: refresh,
  });

  const stopped = PROBLEMS.includes(link.status);
  const failing = !stopped && link.status !== "ok" && link.status !== "waiting";
  const Icon = stopped || failing ? AlertCircle : link.status === "waiting" ? Clock : CheckCircle2;
  const mt = link.exchange === "metatrader", market = tx(link.market === "futures" ? "futures" : "spot");

  return (
    <li className="grid gap-x-4 gap-y-3 py-3 sm:grid-cols-[minmax(0,1fr)_12rem_auto] sm:items-center">
      <div className="flex min-w-0 items-start gap-3">
        <Icon className={cn("mt-0.5 h-5 w-5 shrink-0",
          stopped ? "text-destructive" : failing ? "text-amber-500" : link.status === "waiting" ? "text-muted-foreground" : "text-green-500")} />
        <div className="min-w-0 space-y-0.5">
          <p className="font-medium">
            {NAMES[link.exchange] ?? link.exchange}{!mt && <> · {market}</>}
            <span className="ms-2 text-xs font-normal text-muted-foreground"><bdi dir="ltr" className="font-mono">{mt ? link.accounts?.map(a => a.login).join(" · ") : `…${link.keyEnd}`}</bdi></span>
          </p>
          {link.status === "waiting" && <p className="text-sm text-muted-foreground">{mt ? say("Waiting for the add-on in your MetaTrader.") : tx("linkWaiting")}</p>}
          {mt && link.status === "ok" && link.lastOkAt && Date.now() - Date.parse(link.lastOkAt) > SILENT_MS && (
            <p className="text-sm text-muted-foreground">{say("MetaTrader is closed right now. New trades arrive as soon as you open it.")}</p>
          )}
          {(stopped || failing) && (
            <p className={cn("text-sm", stopped ? "text-destructive" : "text-amber-600 dark:text-amber-400")}>
              {tx(link.status as ImportKey)}{failing && <> {tx("retrySoon")}</>}
            </p>
          )}
          {link.status === "bad_key" && (
            <p className="text-xs text-muted-foreground">
              {say("If you changed or deleted this key on the exchange, correct it there and press Check now, or connect a new key below.")}
              {address && <> {say("If the key is limited to certain IP addresses, this one must be in the list:")} <b className="text-foreground"><bdi dir="ltr">{address}</bdi></b></>}
            </p>
          )}
          {link.older && !stopped && (
            <p className="text-xs text-muted-foreground">
              {!link.older.waitsUntil && <Loader2 className="me-1 inline h-3 w-3 animate-spin" />}
              {link.older.waitsUntil
                ? say("Some older futures trades are still missing: Binance allows only a few history files a month. The rest follows by itself from {date}.", { date: new Date(link.older.waitsUntil).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }) })
                : link.older.files
                ? say("Collecting trades older than 3 months: {n} of {total} quarters read. OKX prepares only some a day, so this can take a day or two.", { n: link.older.files.read, total: link.older.files.total })
                : link.exchange === "kucoin"
                ? say("Reading older KuCoin trades week by week, back to 2017: {n}% done.", { n: link.older.percent ?? 0 })
                : link.older.percent === null
                ? say("Collecting futures trades older than 3 months. Binance can take a while to prepare them.")
                : say("Looking through every Binance pair for older trades: {n}% done.", { n: link.older.percent })}
            </p>
          )}
          {link.lastOkAt && (
            <p className="text-xs text-muted-foreground">
              {mt ? say("Last heard from it: {when}", { when: ago(link.lastOkAt) }) : tx("linkChecked", { when: ago(link.lastOkAt) })}
              {link.lastAdded > 0 && <> · {tx("linkAdded", { n: link.lastAdded })}</>}
            </p>
          )}
        </div>
      </div>
      {children}
      <div className="flex shrink-0 justify-end gap-2 sm:min-w-60">
        {/* A refused key may have been corrected on the exchange since. */}
        {!mt && (!stopped || link.status === "bad_key") && (
          <Button size="sm" variant="outline" className="gap-2" disabled={check.isPending} onClick={() => check.mutate()}>
            {check.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
            {tx(check.isPending ? "linkChecking" : "checkNow")}
          </Button>
        )}
        <Button size="sm" variant="ghost" className="gap-2 text-muted-foreground" disabled={remove.isPending}
          onClick={() => { if (window.confirm(tx("disconnectAsk"))) remove.mutate(); }}>
          <Unlink className="h-4 w-4" />{tx("disconnect")}
        </Button>
      </div>
    </li>
  );
}
