import { useEffect, type ReactNode } from "react";
import { Link, useLocation } from "wouter";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, ExternalLink, Info } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SeeExample } from "@/components/Example";
import { useToast } from "@/hooks/use-toast";
import { getJson } from "@/lib/get-json";
import { useGuideText } from "@/lib/guide-text";
import { useTradeFormText } from "@/lib/trade-form-text";
import { LanguageButtons } from "@/components/Languages";
import { CurrencyButtons } from "@/components/layout/CurrencyPicker";
import { say } from "@/lib/say";
import { cn } from "@/lib/utils";

/** What GET /api/guide answers (api-python/traderboard/guide.py). */
interface GuideState {
  trades: number; withoutCloseTime: number;
  report: { wins: number; losses: number; days: number; neededEach: number; neededDays: number; ready: boolean };
  lastDay: string | null; firstFinished: string | null; lastFinished: string | null; hasNote: boolean; reviewSeen: boolean; hidden: boolean;
}

export const GUIDE_KEY = ["guide"];

export function useGuide() {
  return useQuery<GuideState>({ queryKey: GUIDE_KEY, queryFn: () => getJson("/api/guide"), staleTime: 60_000, retry: 1 });
}

export function useUpdateGuide() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (change: { hidden?: boolean; reviewSeen?: true }): Promise<GuideState> => {
      const r = await fetch("/api/guide", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(change) });
      if (!r.ok) throw new Error(`Request failed (${r.status})`);
      return r.json();
    },
    onSuccess: state => qc.setQueryData(GUIDE_KEY, state),
  });
}

/** Ticks off "see your first review" once a review with trades in it is on screen. */
export function useReviewSeen(shown: boolean) {
  const { data } = useGuide();
  const { mutate } = useUpdateGuide();
  const first = shown && !!data && !data.reviewSeen;
  useEffect(() => { if (first) mutate({ reviewSeen: true }); }, [first, mutate]);
}

// The exchanges' own help pages, with the name of the file to choose.
const EXPORT_PAGES = [
  { name: "Binance", file: "Trade History", url: "https://www.binance.com/en/support/faq/how-to-download-spot-trading-transaction-history-statement-e4ff64f2533f4d23a0b3f8f17f510eab" },
  // Not "Closed P&L": it leaves out when each trade was opened.
  { name: "Bybit", file: "Trade History", url: "https://www.bybit.com/en/help-center/article/How-to-Self-Export-Account-Data" },
  { name: "OKX", file: "Trading history", url: "https://www.okx.com/help/how-to-check-download-order-history-position-history-and-trading-history" },
  { name: "Bitget", file: "Order history", url: "https://www.bitget.com/support/articles/12560603824169" },
  // Order Center > Export, for spot. Futures come with a connection.
  { name: "KuCoin", file: "Spot orders, .csv", url: "https://www.kucoin.com/support/14047696578841" },
  { name: "MetaTrader 5", file: "Report", url: "https://www.metatrader5.com/en/terminal/help/trading/report" },
  { name: "MetaTrader 4", file: "Save as Report", url: "https://www.metatrader4.com/en/trading-platform/help/overview/terminal/terminal_account_history" },
];

/** `folded`: only its first line, until it is opened. */
export function ExportHelp({ folded = false }: { folded?: boolean }) {
  const gx = useGuideText(), box = "space-y-1.5 text-xs text-muted-foreground";
  const list = (
    <ul className="space-y-1">
      {EXPORT_PAGES.map(p => (
        <li key={p.name}>
          <a href={p.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-primary hover:underline">
            <bdi dir="ltr">{p.name}: {p.file}</bdi><ExternalLink className="h-3 w-3 shrink-0" />
          </a>
        </li>
      ))}
    </ul>
  );
  return folded ? <details className={box}><summary className="cursor-pointer hover:text-foreground">{gx("exportHelp")}</summary>{list}</details> : <div className={box}><p>{gx("exportHelp")}</p>{list}</div>;
}

function Meter({ label, value, needed }: { label: string; value: number; needed: number }) {
  const have = Math.min(value, needed);
  return (
    <div className="space-y-1">
      <div className="flex justify-between gap-2 text-xs"><span className="text-muted-foreground">{label}</span><bdi dir="ltr" className="font-medium">{have}/{needed}</bdi></div>
      <div className="h-1.5 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-primary" style={{ width: `${(have / needed) * 100}%` }} /></div>
    </div>
  );
}

function Step({ number, title, done, muted, children }: { number: number; title: string; done: string | false; muted?: boolean; children: ReactNode }) {
  return (
    <li className={cn("flex min-w-0 gap-3 rounded-lg border border-border p-4", muted && "opacity-75")}>
      <span className={cn("flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold",
        done ? "bg-green-600 text-white" : muted ? "bg-muted text-muted-foreground" : "bg-primary text-primary-foreground")}>
        {done ? <Check className="h-3.5 w-3.5" /> : number}
      </span>
      <div className="min-w-0 flex-1 space-y-3">
        <p className="font-medium leading-6">{title}</p>
        {done ? <p className="text-sm text-muted-foreground">{done}</p> : children}
      </div>
    </li>
  );
}

/**
 * The guide itself. Shows nothing once it has been hidden, or if its data cannot be read.
 * The import page passes `onImport`, because a link to the page you are on does nothing.
 */
export function Guide({ onImport }: { onImport?: () => void }) {
  const gx = useGuideText();
  const tx = useTradeFormText();
  const { toast } = useToast();
  const { data: g } = useGuide();
  const update = useUpdateGuide();
  if (!g || g.hidden) return null;

  const started = g.trades > 0;
  const { ready } = g.report;
  const doneCount = [started, g.reviewSeen, g.hasNote].filter(Boolean).length;
  const complete = doneCount === 3;
  const hide = () => update.mutate({ hidden: true }, { onError: () => toast({ title: gx("failed"), variant: "destructive" }) });
  // One main button at a time: the first step that can be done now.
  const main = !started ? 1 : !g.reviewSeen && g.lastFinished ? 2 : 3;
  const text = "text-sm text-muted-foreground";

  return (
    <section aria-label={gx("going")} data-testid="guide" className="@container rounded-xl border border-border bg-card p-5 text-card-foreground">
      <div className={cn("flex items-start justify-between gap-3", !complete && "mb-4")}>
        <div className="min-w-0 flex-1 space-y-1">
          <h2 className="text-lg font-semibold">{complete ? gx("allDone") : started ? gx("going") : gx("welcome")}</h2>
          <p className={text}>{complete ? gx("allDoneText") : started ? <>{gx("progress")}: <bdi dir="ltr">{doneCount}/3</bdi></> : gx("intro")}</p>
        </div>
        <Button size="sm" className="shrink-0" variant={complete ? "default" : "ghost"} title={gx("hideHint")} disabled={update.isPending} onClick={hide}>
          {complete ? gx("close") : gx("hide")}
        </Button>
      </div>
      {!started && (
        <div className="mb-4 space-y-3">
          <LanguageButtons label={gx("language")} />
          <CurrencyButtons />
        </div>
      )}
      {!complete && (
        <ol className="grid gap-3 @3xl:grid-cols-3">
          <Step number={1} title={gx("s1")} done={started && gx("s1Done", g.trades)}>
            <p className={text}>{gx("s1Text")}</p>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
              <Button asChild size="sm"><Link href="/import?way=api">{say("Connect an exchange")}</Link></Button>
              <Button asChild size="sm" variant="outline"><Link href="/import?way=mt">MetaTrader</Link></Button>
              <Button asChild size="sm" variant="outline"><Link href="/import?way=file">{say("Import a file")}</Link></Button>
              <Link href="/trades?add=1" className="text-sm text-primary hover:underline">{tx("orByHand")}</Link>
            </div>
            {!onImport && <SeeExample />}
            <ExportHelp folded />
          </Step>
          <Step number={2} title={gx("s2")} muted={!started} done={g.reviewSeen && gx("s2Done")}>
            <p className={text}>{gx("s2Text")}</p>
            {/* Right after an import the same button stands above the guide. */}
            {g.lastFinished && <Button asChild size="sm" variant={main === 2 && !onImport ? "default" : "outline"}><Link href={`/review?from=${g.firstFinished}&to=${g.lastFinished}`}>{gx("s2Button")}</Link></Button>}
          </Step>
          <Step number={3} title={gx("s3")} muted={!started} done={g.hasNote && gx("s3Done")}>
            <p className={text}>{gx("s3Text")}</p>
            {g.lastDay && <Button asChild size="sm" variant={main === 3 ? "default" : "outline"}><Link href={`/day/${g.lastDay}`}>{gx("s3Button")}</Link></Button>}
          </Step>
        </ol>
      )}
      {!complete && started && (
        <div className="mt-4 grid items-center gap-x-8 gap-y-3 border-t border-border pt-4 @3xl:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)_auto]">
          <div className="min-w-0 space-y-0.5"><p className="text-sm font-medium">{gx("habits")}</p><p className="text-xs text-muted-foreground">{ready ? gx("habitsReady") : gx("habitsText")}</p></div>
          {ready ? <><span /><Button asChild size="sm" variant="outline"><Link href="/behavior?range=all">{gx("habitsButton")}</Link></Button></> : (
            <>
              <div className="min-w-0 space-y-2">
                <div className="grid gap-x-4 gap-y-2 @lg:grid-cols-3">
                  <Meter label={gx("wins")} value={g.report.wins} needed={g.report.neededEach} />
                  <Meter label={gx("losses")} value={g.report.losses} needed={g.report.neededEach} />
                  <Meter label={gx("days")} value={g.report.days} needed={g.report.neededDays} />
                </div>
                {g.withoutCloseTime > 0 && <p className="text-xs text-muted-foreground">{gx("noClose", g.withoutCloseTime)}</p>}
              </div>
              {onImport ? <Button size="sm" variant="outline" onClick={onImport}>{gx("more")}</Button> : <Button asChild size="sm" variant="outline"><Link href="/import">{gx("more")}</Link></Button>}
            </>
          )}
        </div>
      )}
    </section>
  );
}

const TRADE_PAGES = ["/review", "/calendar", "/strategies", "/trades", "/behavior", "/risk", "/income", "/trends", "/positions", "/reports"];

/** On pages made of the customer's trades: why they are empty, and where to go. */
export function NoTradesNotice() {
  const gx = useGuideText();
  const tx = useTradeFormText();
  const [path] = useLocation();
  const { data: g } = useGuide();
  if (!g || g.trades > 0) return null;
  // The dashboard shows the guide, unless it was hidden.
  if (!TRADE_PAGES.includes(path) && !(path === "/" && g.hidden)) return null;
  return (
    <div role="status" className="mb-6 flex flex-wrap items-center gap-3 rounded-lg border border-primary/30 bg-primary/5 p-3 text-sm">
      <Info className="h-4 w-4 shrink-0 text-primary" />
      <p className="min-w-0 flex-1 basis-48">{gx("empty")}</p>
      <div className="flex flex-wrap gap-2">
        <Button asChild size="sm"><Link href="/import">{gx("s1Button")}</Link></Button>
        <Button asChild size="sm" variant="outline"><Link href="/trades?add=1">{tx("add")}</Link></Button>
        <SeeExample />
      </div>
    </div>
  );
}

/** Settings: brings the guide back after it was hidden. */
export function GuideSetting() {
  const gx = useGuideText();
  const { toast } = useToast();
  const [, go] = useLocation();
  const update = useUpdateGuide();
  const show = () => update.mutate({ hidden: false }, {
    onSuccess: () => go("/"),
    onError: () => toast({ title: gx("failed"), variant: "destructive" }),
  });
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 py-4 last:pb-0">
      <div className="min-w-0 space-y-0.5">
        <p className="font-medium">{gx("settingsTitle")}</p>
        <p className="text-sm text-muted-foreground">{gx("settingsText")}</p>
      </div>
      <Button variant="outline" disabled={update.isPending} onClick={show}>{gx("show")}</Button>
    </div>
  );
}
