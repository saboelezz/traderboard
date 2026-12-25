import type { ReactNode } from "react";
import { Link } from "wouter";
import { ArrowRight, CheckCircle2, FileText, Info, Layers, PencilLine } from "lucide-react";
import { ExchangeLinkRow, useAgo, useExchangeLinks } from "@/components/ExchangeLinks";
import { Fill } from "@/components/Fill";
import { hover } from "@/components/FollowTip";
import { Panel, Tile } from "@/components/Panel";
import { TradesTip } from "@/components/Tips";
import { Button } from "@/components/ui/button";
import { dayText, exchangeName, gapPart, gapsOf, useCoverage } from "@/lib/coverage";
import { QUIET_DAYS, useDataHealth, type Source } from "@/lib/data-health";
import { useHealthTemplate, useHealthText } from "@/lib/health-text";
import { useImportText } from "@/lib/import-text";
import { directed, say } from "@/lib/say";
import { spanDates } from "@/lib/span";
import { cn } from "@/lib/utils";

/** Where the trades come from: each connection and each exchange from a file, with what it brought and what to do with it. The one home for this; Source Health tells whether it is right. */

const n0 = (n: number) => n.toLocaleString("en-US");

/** "Binance · Spot", in the reader's language. */
export function useSourceName() {
  const tx = useHealthText();
  return (e: string, m: string) => directed(`${exchangeName(e)} · ${m === "spot" || m === "futures" || m === "options" ? tx(m) : m === "margin" ? say("Margin") : m}`);
}
/** "Today", "6 days ago". */
export function useDaysAgo() {
  const tx = useHealthText();
  return (n: number) => (n === 0 ? tx("today") : n === 1 ? tx("yesterday") : tx("ago", { n }));
}

/** What one source brought: how many trades, and from when to when. */
function Brought({ s, all }: { s?: Source; all: number }) {
  const tx = useHealthText(), daysAgo = useDaysAgo();
  if (!s) return <p className="text-sm text-muted-foreground">{say("No trades from here yet")}</p>;
  return (
    <div className="min-w-0 text-sm">
      <p className="font-semibold">{tx("found", { n: n0(s.trades) })}</p>
      <span aria-hidden className="my-1 block h-1.5 max-w-44 rounded-full bg-muted"><span className="block h-full rounded-full bg-primary/70" style={{ width: `${Math.max(2, (s.trades / Math.max(1, all)) * 100)}%` }} /></span>
      <p className="text-xs text-muted-foreground">{spanDates(s.firstDay, s.lastDay)}</p>
      <p className={cn("text-xs", s.daysSinceLast >= QUIET_DAYS ? "text-amber-700 dark:text-amber-300" : "text-muted-foreground")}>{tx("last")}: {daysAgo(s.daysSinceLast)}</p>
    </div>
  );
}

function PlainRow({ icon: Icon, name, note, action, children }: { icon: typeof FileText; name: ReactNode; note: ReactNode; action?: ReactNode; children: ReactNode }) {
  return (
    <li className="grid gap-x-4 gap-y-3 py-3 sm:grid-cols-[minmax(0,1fr)_12rem_auto] sm:items-center">
      <div className="flex min-w-0 items-start gap-3"><Icon aria-hidden className="mt-0.5 h-5 w-5 shrink-0 text-muted-foreground" /><div className="min-w-0"><p className="font-medium">{name}</p><p className="text-xs text-muted-foreground">{note}</p></div></div>
      {children}
      <div className="flex justify-end sm:min-w-40">{action}</div>
    </li>
  );
}

export function TradeSources({ onFile }: { /** Opens the file form; without it (the example account) nothing can be added. */ onFile?: () => void }) {
  const tx = useHealthText(), ix = useImportText(), name = useSourceName(), daysAgo = useDaysAgo(), ago = useAgo();
  const { data: h } = useDataHealth(), { data: x } = useExchangeLinks(), links = x?.links ?? [];
  if (!h || (h.trades === 0 && !links.length)) return null;
  const same = (s: Source) => links.findIndex(l => l.exchange === s.exchange && l.market === s.market);
  const loose = h.sources.filter(s => same(s) < 0), arriving = h.sources.filter(s => links.some(l => l.exchange === s.exchange)).reduce((a, s) => a + s.trades, 0);
  const byHand = h.trades - h.sources.reduce((a, s) => a + s.trades, 0);
  const first = h.sources.map(s => s.firstDay).sort()[0], latest = [...h.sources].sort((a, b) => a.daysSinceLast - b.daysSinceLast)[0];
  const checked = links.map(l => l.lastOkAt).filter((d): d is string => !!d).sort().pop();
  return (
    <Panel title={tx("sourcesTitle")} icon={Layers} note={links.length ? ix("linksDesc") : undefined}>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="px-1">
          <p className="text-[11px] text-muted-foreground">{say("All trades")}</p>
          <p className="text-3xl font-bold leading-tight tabular-nums">{n0(h.trades)}</p>
          {first && latest && <p className="text-[11px] text-muted-foreground">{spanDates(first, latest.lastDay)}</p>}
        </div>
        <Tile label={say("From connected exchanges")} value={n0(arriving)} note={checked ? ix("linkChecked", { when: ago(checked) }) : links.length ? undefined : say("None connected yet")} />
        <Tile label={say("Without a connection")} value={n0(h.trades - arriving)} note={h.trades > arriving ? say("From files or added by hand") : undefined} />
        {latest && <Tile label={tx("last")} value={dayText(latest.lastDay)} note={daysAgo(latest.daysSinceLast)} />}
      </div>
      <ul className="mt-3 divide-y divide-border border-t border-border">
        {links.map((l, i) => { const s = h.sources.find(q => same(q) === i); return <ExchangeLinkRow key={l.id} link={l} address={x?.address ?? null}><Brought s={s} all={h.trades} /></ExchangeLinkRow>; })}
        {loose.map(s => (
          <PlainRow key={s.exchange + s.market} icon={FileText} name={name(s.exchange, s.market)} note={links.some(l => l.exchange === s.exchange) ? null : say("New trades do not arrive by themselves.")}
            action={onFile && <Button size="sm" variant="outline" onClick={onFile}>{say("Add a newer file")}</Button>}><div {...hover(() => <TradesTip title={name(s.exchange, s.market)} from={s.firstDay} to={s.lastDay} where={{ exchange: s.exchange, market: s.market }} />)}><Brought s={s} all={h.trades} /></div></PlainRow>
        ))}
        {byHand > 0 && <PlainRow icon={PencilLine} name={say("Added by hand")} note={say("Added by hand on the Trades page.")}><p className="text-sm font-semibold">{tx("found", { n: byHand })}</p></PlainRow>}
      </ul>
    </Panel>
  );
}

/** Beside it, in a few lines: whether anything is missing. Source Health has the whole answer. */
export function IsItComplete() {
  const T = useHealthTemplate(), { data: h } = useDataHealth(), { data: c } = useCoverage(), gaps = gapsOf(c);
  if (!h || h.trades === 0) return null;
  const B = ({ n }: { n: number }) => <bdi dir="ltr" className="tabular-nums">{n0(n)}</bdi>;
  return (
    <Panel title={say("Is it complete?")} icon={CheckCircle2}>
      <div className="space-y-3 text-sm">
        <p className={cn("font-medium", h.issues ? "text-amber-700 dark:text-amber-300" : "text-emerald-700 dark:text-emerald-400")}>
          {h.issues ? <Fill text={T("someIssues")} parts={{ n: <B n={h.issues} />, t: <B n={h.trades} /> }} /> : <Fill text={T("allGood")} parts={{ n: <B n={h.trades} /> }} />}
        </p>
        {gaps.length > 0 && (
          <div className="text-xs">
            <p className="flex items-center gap-1.5 font-semibold"><Info aria-hidden className="h-3.5 w-3.5 text-primary" />{say("Not in your numbers:")}</p>
            <ul className="mt-1 space-y-1 text-muted-foreground">
              {gaps.slice(0, 4).map(g => <li key={g.id}>{gapPart(g)}</li>)}
              {gaps.length > 4 && <li>{say("and {n} more", { n: gaps.length - 4 })}</li>}
            </ul>
          </div>
        )}
        <Link href="/health" className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline">{say("See what we have, and what is missing")}<ArrowRight aria-hidden className="h-3 w-3 rtl:rotate-180" /></Link>
      </div>
    </Panel>
  );
}
