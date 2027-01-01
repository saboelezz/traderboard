import { useState } from "react";
import { Link } from "wouter";
import { AlertTriangle, CheckCircle2, ChevronDown, CircleSlash, Info, Loader2, Lock } from "lucide-react";
import { hover } from "@/components/FollowTip";
import { Switch } from "@/components/Panel";
import { TipBox } from "@/components/Tips";
import { dayText, exchangeName, gapsOf, noteText, useCoverage, type CoverItem, type Coverage, gapList } from "@/lib/coverage";
import { say } from "@/lib/say";
import { spanDates } from "@/lib/span";
import { useKept } from "@/lib/use-kept";
import { cards } from "@/lib/cards";
import { cn } from "@/lib/utils";

const STATE: Record<CoverItem["state"], { icon: typeof Info; label: () => string; tone: string }> = {
  full: { icon: CheckCircle2, label: () => say("Complete"), tone: "text-emerald-600 dark:text-emerald-400" },
  part: { icon: AlertTriangle, label: () => say("Part of it"), tone: "text-amber-600 dark:text-amber-400" },
  reading: { icon: Loader2, label: () => say("Still arriving"), tone: "text-primary" },
  refused: { icon: Lock, label: () => say("Not allowed"), tone: "text-red-600 dark:text-red-400" },
  none: { icon: CircleSlash, label: () => say("Not read"), tone: "text-muted-foreground" },
};

/** Where the data begins, on a line from the first thing we know of until today. */
function Line({ item, c }: { item: CoverItem; c: Coverage }) {
  const start = Date.parse(c.start ?? c.today), span = Math.max(1, Date.parse(c.today) - start);
  if (item.state === "none" || item.state === "refused") return <span className="block h-2 rounded-full border border-dashed border-border" />;
  const from = item.since && item.state !== "full" ? item.since : item.state === "reading" ? null : c.start;
  const at = from ? Math.min(99, Math.max(0, ((Date.parse(from) - start) / span) * 100)) : 0;
  return (
    <span className={cn("relative block h-2 overflow-hidden rounded-full", at > 0 && "border border-dashed border-amber-500/60")}>
      <span className={cn("absolute inset-y-0 end-0 rounded-full", item.state === "reading" ? "animate-pulse bg-primary/50" : "bg-emerald-500/80")} style={{ width: `${100 - at}%` }} />
    </span>
  );
}

/** The whole report: every kind of data, one exchange at a time. What is not read, and cannot be put right by the customer, waits folded at the end. */
export function CoverageReport() {
  const { data: c } = useCoverage(), gaps = gapsOf(c);
  const [kept, setKept] = useKept("tb_health_exchange", "", x => (typeof x === "string" ? x : null)), [more, setMore] = useState(false);
  if (!c?.items.length) return null;
  const exchanges = [...new Set(c.items.map(i => i.exchange))], shown = exchanges.includes(kept) ? kept : exchanges[0];
  const mine = c.items.filter(i => i.exchange === shown), aside = mine.filter(i => i.state === "none" && !i.fix);
  const groups = [["trades", say("Trades")], ["money", say("Money and payments")], ["balance", say("Balance")]] as const;
  return (
    <section className="scroll-mt-16 rounded-xl border border-border bg-card" id="coverage">
      <div className="space-y-2 px-4 pt-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-semibold">{say("What we have, and what is missing")}</h2>
          {exchanges.length > 1 && <Switch value={shown} options={exchanges.map(e => [e, exchangeName(e)] as const)} onChange={setKept} label={say("Exchange")} />}
        </div>
        {gaps.length > 0 && <p className="flex items-start gap-2 text-sm"><Info aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-primary" /><span><b>{say("Not in your numbers:")}</b> {gapList(gaps)}.</span></p>}
        <p className="max-w-3xl text-xs text-muted-foreground">{say("Each exchange decides how far back it shares each kind of data. What we have is copied exactly as the exchange gives it; a gap below is something the exchange does not share, or that we do not read yet. It does not mean a number is wrong.")}</p>
        <p className="flex flex-wrap gap-x-4 gap-y-1 text-xs">
          {(Object.keys(STATE) as CoverItem["state"][]).filter(s => mine.some(i => i.state === s)).map(s => { const S = STATE[s]; return <span key={s} {...hover(() => <TipBox title={S.label()} lines={mine.filter(i => i.state === s).map(i => ({ name: say(i.name), value: i.count ? i.count.toLocaleString("en-US") : "–" }))} />)} className="tipped inline-flex items-center gap-1"><S.icon aria-hidden className={cn("h-3.5 w-3.5", S.tone)} /><b className="tabular-nums">{mine.filter(i => i.state === s).length}</b> {S.label()}</span>; })}
        </p>
        {c.stopped.map(s => (
          <p key={s.exchange + s.market} className="rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs">
            <b>{exchangeName(s.exchange)} · {s.market === "futures" ? say("Futures") : say("Spot")}:</b> {s.since ? say("the connection has a problem, so nothing newer than {date} has arrived.", { date: dayText(s.since) }) : say("the connection has a problem, so nothing has arrived yet.")} <Link href="/import" className="text-primary hover:underline">{say("Check your connection")}</Link>
          </p>
        ))}
      </div>
      <div className="overflow-x-auto px-4 py-3">
        {exchanges.length === 1 && <h3 className="font-semibold">{exchangeName(shown)}</h3>}
        <table ref={cards} className="cards w-full table-fixed text-sm md:min-w-[720px]">
          <colgroup><col className="w-[22%]" /><col className="w-[14%]" /><col className="w-[8%]" /><col className="w-[24%]" /><col /></colgroup>
          <thead><tr className="text-xs text-muted-foreground">
            <th className="py-2 text-start font-medium">{say("Data")}</th><th className="py-2 text-start font-medium">{say("Do we have it?")}</th><th className="py-2 pe-4 text-end font-medium">{say("Entries")}</th>
            <th className="py-2 text-start font-medium"><span className="flex justify-between pe-4"><span>{c.start ? dayText(c.start) : ""}</span><span>{say("Today")}</span></span></th><th className="py-2 text-start font-medium">{say("In plain words")}</th>
          </tr></thead>
          {groups.map(([g, title]) => {
            const list = mine.filter(i => i.group === g && (more || !aside.includes(i)));
            return list.length > 0 && (
              <tbody key={g}>
                <tr><th colSpan={5} className="pb-1 pt-3 text-start text-[10px] font-semibold uppercase tracking-wide text-primary">{title}</th></tr>
                {list.map(i => { const S = STATE[i.state]; return (
                  <tr key={i.id} className="border-t border-border/60 align-top" {...hover(() => (
                    <TipBox title={say(i.name)} sub={S.label()} lines={[{ name: say("Entries"), value: i.count.toLocaleString("en-US") }, !!i.first && { name: say("First"), value: dayText(i.first) }, !!(i.last ?? i.first) && { name: say("Latest"), value: dayText((i.last ?? i.first)!) }, i.state === "part" && !!i.since && { name: say("Complete from"), value: dayText(i.since) }]} />
                  ))}>
                    <td className="py-2 pe-3 font-medium">{say(i.name)}</td>
                    <td className="card-net py-2 pe-2"><span className={cn("inline-flex items-center gap-1.5 text-xs font-semibold", S.tone)}><S.icon aria-hidden className={cn("h-3.5 w-3.5 shrink-0", i.state === "reading" && "animate-spin")} />{S.label()}</span></td>
                    <td className="py-2 pe-4 text-end tabular-nums">{i.state === "none" && !i.count ? "–" : i.count.toLocaleString("en-US")}</td>
                    <td className="card-bare py-2 pe-4"><span className="mt-1.5 block"><Line item={i} c={c} /></span>{i.first && i.group !== "balance" && <span className="mt-1 block whitespace-nowrap text-[10px] text-muted-foreground">{i.last && i.last !== i.first ? spanDates(i.first, i.last) : dayText(i.first)}</span>}</td>
                    <td className="card-bare py-2 text-xs text-muted-foreground">
                      {i.state === "part" && i.since && <b className="text-foreground">{say("Complete from {date}.", { date: dayText(i.since) })} </b>}{noteText(i.note)}{i.fix && <span className="block">{noteText(i.fix)}</span>}
                    </td>
                  </tr>); })}
              </tbody>
            );
          })}
        </table>
        {aside.length > 0 && (
          <button type="button" aria-expanded={more} onClick={() => setMore(m => !m)} className="flex w-full items-start gap-2 border-t border-border/60 py-2 text-start text-xs text-muted-foreground hover:text-foreground">
            <CircleSlash aria-hidden className="mt-0.5 h-3.5 w-3.5 shrink-0" /><span className="min-w-0 flex-1"><b className="text-foreground">{say("Not read")} ({aside.length}):</b> {aside.map(i => say(i.name)).join(" · ")}</span><ChevronDown aria-hidden className={cn("mt-0.5 h-3.5 w-3.5 shrink-0 transition-transform", more && "rotate-180")} />
          </button>
        )}
      </div>
      <p className="px-4 pb-4 text-[11px] text-muted-foreground">{say("The filled part is what we have; the dashed part is before the exchange's limit.")}</p>
    </section>
  );
}

/** One line that names the gaps, for pages whose totals they touch. */
export function CoverageNote({ group, from }: { group: CoverItem["group"]; from?: string }) {
  const { data: c } = useCoverage(), gaps = gapsOf(c, group, from);
  if (!c || (!gaps.length && !c.stopped.length)) return null;
  return (
    <div className="flex items-start gap-2 rounded-xl border border-border bg-card px-4 py-2.5 text-xs">
      <Info aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
      <p className="min-w-0 flex-1">
        {c.stopped.length > 0 && <b className="text-red-600 dark:text-red-400">{say("A connection has stopped, so new trades are missing.")} </b>}
        {gaps.length > 0 && <><b>{say("Not in these numbers:")}</b> {gapList(gaps)}. {say("Everything shown is as the exchange gives it.")}</>}{" "}
        <Link href="/health" className="font-semibold text-primary hover:underline">{say("See what we have")}</Link>
      </p>
    </div>
  );
}
