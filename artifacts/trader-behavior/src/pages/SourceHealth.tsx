import { useMemo, useState, type ReactNode } from "react";
import { Link } from "wouter";
import { AlertTriangle, ArrowRight, CheckCircle2, ChevronDown, Layers, ListChecks } from "lucide-react";
import { AccuracyHead } from "@/components/Accuracy";
import { CoinLogo } from "@/components/CoinLogo";
import { CoverageReport } from "@/components/Coverage";
import { hover } from "@/components/FollowTip";
import { MyDataHead } from "@/components/MyData";
import { Panel } from "@/components/Panel";
import { TipBox, TradesTip } from "@/components/Tips";
import { useDaysAgo, useSourceName } from "@/components/TradeSources";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { QUIET_DAYS, STALE_DAYS, useDataHealth, type CheckId, type Health } from "@/lib/data-health";
import { useHealthText, type HealthKey } from "@/lib/health-text";
import { useI18n } from "@/lib/i18n";
import { say } from "@/lib/say";
import { cn } from "@/lib/utils";

/**
 * Source Health: "Is my data complete and correct?" The answer first, then anything to look at, then what each
 * exchange shares and what is missing. Where the trades come from is told in full on Import.
 */

/** Where to fix each problem. */
const FIX: Record<CheckId, "/trades" | "/import"> = {
  no_result: "/import", duplicates: "/trades", no_close_time: "/import", no_fees: "/import", stale_open: "/import", quiet_source: "/import",
};
const daysOf = (id: CheckId) => (id === "quiet_source" ? QUIET_DAYS : STALE_DAYS);
const Ltr = ({ children }: { children: ReactNode }) => <bdi dir="ltr" className="tabular-nums">{children}</bdi>;

/** Only what needs a look, with why it matters, what to do and the trades themselves. */
function ToLookAt({ checks }: { checks: Health["checks"] }) {
  const { lang } = useI18n(), tx = useHealthText(), sourceName = useSourceName();
  const [open, setOpen] = useState<CheckId | null>(null);
  const stamp = useMemo(() => new Intl.DateTimeFormat(`${lang}-u-nu-latn`, { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }), [lang]);
  return (
    <Panel title={say("To look at")} icon={AlertTriangle}>
      <ul className="-my-3 divide-y divide-border/60">
        {checks.map(c => {
          const isOpen = open === c.id;
          return (
            <li key={c.id} className="space-y-1 py-3">
              <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                <span className="text-sm font-medium">{tx(`title_${c.id}` as HealthKey, { d: STALE_DAYS })}</span>
                <span className="whitespace-nowrap text-xs font-semibold text-amber-700 dark:text-amber-300">{tx("found", { n: c.count.toLocaleString("en-US") })}</span>
              </div>
              <p className="max-w-3xl text-xs text-muted-foreground">{tx(`why_${c.id}` as HealthKey, { d: daysOf(c.id) })}</p>
              <p className="max-w-3xl text-xs">{tx(`do_${c.id}` as HealthKey)}</p>
              <div className="flex flex-wrap gap-x-4 pt-1 text-xs">
                <button type="button" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : c.id)} className="inline-flex items-center gap-1 text-primary hover:underline">
                  {isOpen ? tx("hideTrades") : tx("showTrades")}<ChevronDown className={cn("h-3 w-3 transition-transform", isOpen && "rotate-180")} />
                </button>
                <Link href={FIX[c.id]} className="text-primary hover:underline">{FIX[c.id] === "/trades" ? tx("tradesLink") : tx("importLink")}</Link>
              </div>
              {isOpen && (
                <ul className="mt-2 divide-y divide-border/60 rounded-lg bg-muted/50 text-xs">
                  {c.examples.map(e => (
                    <li key={e.id} className="flex flex-wrap justify-between gap-x-3 px-3 py-1.5">
                      <span><Link href={`/trade/${e.id}`} className="text-primary hover:underline"><CoinLogo symbol={e.symbol} size={18} className="me-1.5" /><bdi dir="ltr" className="font-medium">{e.symbol}</bdi></Link> <span className="text-muted-foreground">{e.exchange === "manual" ? "" : sourceName(e.exchange, e.market)}</span></span>
                      <bdi className="text-muted-foreground">{stamp.format(new Date(e.openedAt))}</bdi>
                    </li>
                  ))}
                </ul>
              )}
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}

/** Everything that was checked, a line each. */
function Checks({ checks }: { checks: Health["checks"] }) {
  const tx = useHealthText(), good = checks.filter(c => c.count === 0).length;
  return (
    <Panel title={tx("checksTitle")} icon={ListChecks} aside={<span className={cn("text-xs font-semibold", good === checks.length ? "text-emerald-700 dark:text-emerald-400" : "text-amber-700 dark:text-amber-300")}>{good === checks.length ? tx("ok") : say("{a} of {b}", { a: good, b: checks.length })}</span>}>
      <ul className="space-y-0.5 text-sm">
        {checks.map(c => {
          const title = tx(`title_${c.id}` as HealthKey, { d: STALE_DAYS });
          return (
            <li key={c.id} className="flex items-start gap-2 rounded-md py-1" {...hover(() => <TipBox title={title} lines={[{ name: say("Trades found"), value: c.count }]}><p className="text-muted-foreground">{tx(`why_${c.id}` as HealthKey, { d: daysOf(c.id) })}</p></TipBox>)}>
              {c.count === 0 ? <CheckCircle2 aria-label={tx("ok")} className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" /> : <AlertTriangle aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />}
              <span className="min-w-0 flex-1 leading-5">{title}</span>
              <span className={c.count ? "font-bold text-amber-700 dark:text-amber-300" : "text-muted-foreground"}><Ltr>{c.count}</Ltr></span>
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}

function Sources({ sources }: { sources: Health["sources"] }) {
  const { t } = useI18n(), tx = useHealthText(), name = useSourceName(), ago = useDaysAgo();
  return (
    <Panel title={tx("sourcesTitle")} icon={Layers}>
      <ul className="space-y-2.5 text-sm">
        {sources.map(s => (
          <li key={s.exchange + s.market} {...hover(() => <TradesTip title={name(s.exchange, s.market)} from={s.firstDay} to={s.lastDay} where={{ exchange: s.exchange, market: s.market }} />)}>
            <span className="flex items-baseline justify-between gap-2"><span className="min-w-0 truncate">{name(s.exchange, s.market)}</span><b className="shrink-0"><Ltr>{s.trades.toLocaleString("en-US")}</Ltr></b></span>
            <span className={cn("block text-[11px]", s.daysSinceLast >= QUIET_DAYS ? "text-amber-700 dark:text-amber-300" : "text-muted-foreground")}>{tx("last")}: {ago(s.daysSinceLast)}</span>
          </li>
        ))}
      </ul>
      <Link href="/import" className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline">{t("nav.import")}<ArrowRight aria-hidden className="h-3 w-3 rtl:rotate-180" /></Link>
    </Panel>
  );
}

export default function SourceHealth() {
  const tx = useHealthText(), { data, isLoading, isError, refetch } = useDataHealth();
  const wanted = data?.checks.filter(c => c.count > 0) ?? [];
  return (
    <div className="space-y-3 pb-10">
      <MyDataHead question={tx("question")} />
      {isLoading ? <><Skeleton className="h-32 rounded-xl" /><Skeleton className="h-72 rounded-xl" /></> : isError || !data ? (
        <div className="space-y-3 rounded-xl border border-border p-6 text-sm"><p>{tx("failed")}</p><Button size="sm" variant="outline" onClick={() => refetch()}>{tx("retry")}</Button></div>
      ) : data.trades === 0 ? (
        <>
          <div className="space-y-3 rounded-xl border border-border bg-card p-6 text-sm"><p>{tx("noTrades")}</p><Button asChild size="sm"><Link href="/import">{tx("importLink")}</Link></Button></div>
          <CoverageReport />
        </>
      ) : (
        <div className="grid items-start gap-3 xl:grid-cols-[minmax(0,1fr)_19rem]">
          <div className="min-w-0 space-y-3">
            <AccuracyHead h={data} />
            {wanted.length > 0 && <ToLookAt checks={wanted} />}
            <CoverageReport />
          </div>
          <aside className="grid min-w-0 gap-3 md:grid-cols-2 xl:grid-cols-1">
            <Checks checks={data.checks} />
            {data.sources.length > 0 && <Sources sources={data.sources} />}
          </aside>
        </div>
      )}
    </div>
  );
}
