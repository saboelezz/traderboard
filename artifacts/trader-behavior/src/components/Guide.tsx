import { useEffect, type ReactNode } from "react";
import { Link, useLocation } from "wouter";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, ExternalLink, Info } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { getJson } from "@/lib/get-json";
import { useGuideText } from "@/lib/guide-text";
import { useTradeFormText } from "@/lib/trade-form-text";
import { useI18n, type Lang } from "@/lib/i18n";
import { cn } from "@/lib/utils";

/** What GET /api/guide answers (api-server/src/routes/guide.ts). */
interface GuideState {
  trades: number; withoutCloseTime: number;
  report: { wins: number; losses: number; days: number; neededEach: number; neededDays: number; ready: boolean };
  lastDay: string | null; hasNote: boolean; reportSeen: boolean; hidden: boolean;
}

export const GUIDE_KEY = ["guide"];

export function useGuide() {
  return useQuery<GuideState>({ queryKey: GUIDE_KEY, queryFn: () => getJson("/api/guide"), staleTime: 60_000, retry: 1 });
}

export function useUpdateGuide() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (change: { hidden?: boolean; reportSeen?: true }): Promise<GuideState> => {
      const r = await fetch("/api/guide", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(change) });
      if (!r.ok) throw new Error(`Request failed (${r.status})`);
      return r.json();
    },
    onSuccess: state => qc.setQueryData(GUIDE_KEY, state),
  });
}

/** Ticks off "read your report" once it is opened with enough trades in it. */
export function useReportSeen() {
  const { data } = useGuide();
  const { mutate } = useUpdateGuide();
  const first = !!data?.report.ready && !data.reportSeen;
  useEffect(() => { if (first) mutate({ reportSeen: true }); }, [first, mutate]);
}

// The exchanges' own help pages, with the name of the file to choose.
const EXPORT_PAGES = [
  { name: "Binance", file: "Trade History", url: "https://www.binance.com/en/support/faq/how-to-download-spot-trading-transaction-history-statement-e4ff64f2533f4d23a0b3f8f17f510eab" },
  { name: "Bybit", file: "Closed P&L", url: "https://www.bybit.com/en/help-center/article/How-to-Self-Export-Account-Data" },
  { name: "OKX", file: "Trading history", url: "https://www.okx.com/help/how-to-check-download-order-history-position-history-and-trading-history" },
];

export function ExportHelp() {
  const gx = useGuideText();
  return (
    <div className="space-y-1.5 text-xs text-muted-foreground">
      <p>{gx("exportHelp")}</p>
      <ul className="space-y-1">
        {EXPORT_PAGES.map(p => (
          <li key={p.name}>
            <a href={p.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-primary hover:underline">
              <bdi dir="ltr">{p.name}: {p.file}</bdi><ExternalLink className="h-3 w-3 shrink-0" />
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}

const LANGUAGES: [Lang, string][] = [["en", "English"], ["ar", "العربية"], ["es", "Español"], ["zh", "中文"], ["ru", "Русский"]];

function Languages() {
  const gx = useGuideText();
  const { lang, setLang } = useI18n();
  return (
    <div role="group" aria-label={gx("language")} className="flex flex-wrap gap-1.5">
      {LANGUAGES.map(([code, name]) => (
        <button key={code} type="button" lang={code} aria-pressed={lang === code} onClick={() => setLang(code)}
          className={cn("rounded-md border px-2.5 py-1 text-xs transition-colors",
            lang === code ? "border-primary bg-primary/10 font-medium text-foreground" : "border-border text-muted-foreground hover:text-foreground")}>
          {name}
        </button>
      ))}
    </div>
  );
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
  const read = ready && g.reportSeen;
  const doneCount = [started, read, g.hasNote].filter(Boolean).length;
  const complete = doneCount === 3;
  const hide = () => update.mutate({ hidden: true }, { onError: () => toast({ title: gx("failed"), variant: "destructive" }) });
  // One main button at a time: the first step that can be done now.
  const main = !started ? 1 : ready && !read ? 2 : 3;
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
      {!started && <div className="mb-4"><Languages /></div>}
      {!complete && (
        <ol className="grid gap-3 @3xl:grid-cols-3">
          <Step number={1} title={gx("s1")} done={started && gx("s1Done", g.trades)}>
            <p className={text}>{gx("s1Text")}</p>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
              <Button asChild size="sm"><Link href="/import">{gx("s1Button")}</Link></Button>
              <Link href="/trades?add=1" className="text-sm text-primary hover:underline">{tx("orByHand")}</Link>
            </div>
            <ExportHelp />
          </Step>
          <Step number={2} title={gx("s2")} muted={!started} done={read && gx("s2Done")}>
            <p className={text}>{ready ? gx("s2Ready") : gx("s2Text")}</p>
            {started && !ready && (
              <>
                <Meter label={gx("wins")} value={g.report.wins} needed={g.report.neededEach} />
                <Meter label={gx("losses")} value={g.report.losses} needed={g.report.neededEach} />
                <Meter label={gx("days")} value={g.report.days} needed={g.report.neededDays} />
                {g.withoutCloseTime > 0 && <p className="text-xs text-muted-foreground">{gx("noClose", g.withoutCloseTime)}</p>}
                {onImport
                  ? <Button size="sm" variant="outline" onClick={onImport}>{gx("s2More")}</Button>
                  : <Button asChild size="sm" variant="outline"><Link href="/import">{gx("s2More")}</Link></Button>}
              </>
            )}
            {ready && <Button asChild size="sm" variant={main === 2 ? "default" : "outline"}><Link href="/behavior?range=all">{gx("s2Button")}</Link></Button>}
          </Step>
          <Step number={3} title={gx("s3")} muted={!started} done={g.hasNote && gx("s3Done")}>
            <p className={text}>{gx("s3Text")}</p>
            {g.lastDay && <Button asChild size="sm" variant={main === 3 ? "default" : "outline"}><Link href={`/day/${g.lastDay}`}>{gx("s3Button")}</Link></Button>}
          </Step>
        </ol>
      )}
    </section>
  );
}

const TRADE_PAGES = ["/review", "/calendar", "/strategy", "/heatmaps", "/trades", "/behavior", "/risk", "/pnl-breakdown", "/income", "/trends", "/positions", "/reports"];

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
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card p-6">
      <div className="min-w-0 space-y-0.5">
        <p className="font-medium">{gx("settingsTitle")}</p>
        <p className="text-sm text-muted-foreground">{gx("settingsText")}</p>
      </div>
      <Button variant="outline" disabled={update.isPending} onClick={show}>{gx("show")}</Button>
    </div>
  );
}
