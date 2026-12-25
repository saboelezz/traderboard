import { COMPANY } from "@/lib/company";
import { Fragment, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Link } from "wouter";
import { useQuery } from "@tanstack/react-query";
import { ArrowDownToLine, ArrowLeftRight, ArrowUpFromLine, ChevronDown, CircleCheck, Download, FileDown, Info, RotateCcw, Search, Undo2, X } from "lucide-react";
import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { MoneyTick } from "@/components/Amount";
import { CoinLogo } from "@/components/CoinLogo";
import { CURSOR, hover, tipOf } from "@/components/FollowTip";
import { Ltr, pct } from "@/components/MoneyBoard";
import { PageHead, Panel, ShareBar, Switch, TD, TH, Tile } from "@/components/Panel";
import { SortButton, ariaSort, useSort } from "@/components/SortHead";
import { TipBox } from "@/components/Tips";
import { startOf, slots } from "@/lib/chart-build";
import { slotName, tick } from "@/lib/chart-names";
import { localDay } from "@/lib/dates";
import DateChooser from "@/components/DateChooser";
import { useDates } from "@/lib/use-dates";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { exchangeName, gapPart, gapsOf, gapText, noteText, useCoverage } from "@/lib/coverage";
import { amtSum, currencyWord, plain } from "@/lib/currency";
import { naturalStep } from "@/lib/explore";
import { getJson } from "@/lib/get-json";
import { useI18n } from "@/lib/i18n";
import { say, when } from "@/lib/say";
import { sorted, type SortValue } from "@/lib/sort";
import { useHistory } from "@/lib/use-history";
import { oneOf, useKept } from "@/lib/use-kept";
import { cn } from "@/lib/utils";

/**
 * Money In & Out, from the whole to the single entry: what is the balance of it, where did it come from and go to, when,
 * and every entry by month. Beside it: how complete this is, with whom, and what stands out. Binance Pay, P2P, crypto
 * transfers, bank and card; trades are not part of it. A click on a bar, a kind or a name filters the rest.
 * Data: GET /api/payments (api-python/traderboard/payments.py).
 */
interface Row {
  id: number; at: string; exchange: string; via: string; coin: string; amount: number; value: number | null;
  info: { type?: string; who?: string; fiat?: string; fiatAmount?: number; rate?: number; fee?: number; network?: string; address?: string; method?: string };
}
interface Data { known: boolean; currency: string; most: number | null; rows: Row[] }

const KINDS = {
  person: { name: () => say("People"), about: () => say("Binance Pay, to and from people") },
  business: { name: () => say("Businesses"), about: () => say("Binance Pay, to and from businesses") },
  pay: { name: () => say("Other Binance Pay"), about: () => say("Binance did not say who it was for") },
  p2p: { name: () => say("P2P deals"), about: () => say("Coins bought from or sold to others for cash") },
  bank: { name: () => say("Bank and card"), about: () => say("Bank transfers and card purchases") },
  crypto: { name: () => say("Crypto wallets"), about: () => say("To and from addresses outside the exchange") },
  internal: { name: () => say("Same exchange"), about: () => say("To and from other accounts on the same exchange") },
  gift: { name: () => say("Gifts"), about: () => say("Gifts and red packets") },
  refund: { name: () => say("Refunds"), about: () => say("Money given back to you") },
};
type Kind = keyof typeof KINDS;
const kindOf = (r: Row): Kind => {
  const t = r.info.type;
  if (r.via === "pay") return t === "business" || t === "person" || t === "gift" || t === "refund" ? t : "pay";
  return r.via === "p2p" ? "p2p" : r.via === "crypto" ? (t === "internal" ? "internal" : "crypto") : "bank";
};
const short = (a: string) => (a.length > 16 ? `${a.slice(0, 6)}…${a.slice(-5)}` : a);
const whoOf = (r: Row) => r.info.who ?? (r.info.address ? short(r.info.address) : r.info.method ?? "");
/** One person written in two ways is still one person. */
const same = (name: string) => name.trim().replace(/\s+/g, " ").toLowerCase();
const Money = ({ v, className }: { v: number; className?: string }) => <bdi dir="ltr" className={cn("tabular-nums", className)}>{amtSum(Math.abs(v))}</bdi>;
const coins = (n: number) => Math.abs(n).toLocaleString("en-US", { maximumSignificantDigits: 7 });
const day = (d: string) => when(d, { day: "numeric", month: "short", year: "numeric" });
const stamp = (d: string) => when(d, { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
const cash = (r: Row) => r.info.fiat && r.info.fiatAmount ? (r.amount < 0 ? say("You got {n} {c}", { n: r.info.fiatAmount.toLocaleString("en-US"), c: r.info.fiat }) : say("You paid {n} {c}", { n: r.info.fiatAmount.toLocaleString("en-US"), c: r.info.fiat })) : "";
const details = (r: Row) => [cash(r), r.info.who && r.info.method ? r.info.method : ""].filter(Boolean).join(" · ");

interface Sums { in: number; out: number; n: number }
function sums(rows: Row[]): Sums {
  let inn = 0, out = 0;
  for (const r of rows) if (r.value !== null) { if (r.amount > 0) inn += r.value; else out -= r.value; }
  return { in: inn, out, n: rows.length };
}
/** The rows come newest first, so a group's first one is its latest. */
function groupBy<K extends string>(rows: Row[], key: (r: Row) => K) {
  const m = new Map<K, Row[]>();
  for (const r of rows) { const k = key(r), l = m.get(k); if (l) l.push(r); else m.set(k, [r]); }
  return [...m].map(([k, list]) => ({ key: k, name: whoOf(list[0]), rows: list, last: list[0].at, ...sums(list) }));
}
type Group<K extends string> = ReturnType<typeof groupBy<K>>[number];
/** A name starting with = or + would run as a formula in a spreadsheet. */
const cell = (v: string | number) => { const s = String(v), safe = typeof v === "string" && /^[=+\-@\t\r]/.test(s) ? `'${s}` : s; return /[",\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe; };
const esc = (s: string | number) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
/** So many months are listed at first, and so many entries when they are not in the order of time. */
const MONTHS = 12, PAGE = 50;

/** What was clicked. Kept while the site is open, so coming back finds the page as it was. */
interface View { time?: string; kind?: Kind; who?: string; side: "all" | "in" | "out" }
const START: View = { side: "all" };
const read = (x: unknown): View | null => {
  const v = x as View | null, text = (y: unknown) => y === undefined || typeof y === "string";
  return v && typeof v === "object" && ["all", "in", "out"].includes(v.side) && text(v.time) && text(v.who) && (v.kind === undefined || v.kind in KINDS) ? v : null;
};
const SORTS = ["at", "kind", "who", "value"] as const;

const PAINT = { in: "var(--series-2)", out: "var(--series-1)" } as const;
type Way = keyof typeof PAINT;
const SIDE = { in: () => say("Money in"), out: () => say("Money out") };
const entries = (n: number) => say("[n|# entry|# entries]", { n });
const median = (xs: number[]) => { const s = [...xs].sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const heading = "text-[10px] font-semibold uppercase tracking-wide text-primary";
/** Kept until the site is closed, so coming back finds the page as it was. */
function useSession<T>(key: string, start: T) {
  const [now, set] = useState<T>(() => { try { return JSON.parse(sessionStorage.getItem(key) ?? "null") ?? start; } catch { return start; } });
  useEffect(() => { try { sessionStorage.setItem(key, JSON.stringify(now)); } catch { /* private mode */ } }, [key, now]);
  return [now, set] as const;
}

export default function Payments() {
  const { t } = useI18n(), [range, setRange] = useDates("all");
  const { data, isLoading, isError, refetch } = useQuery<Data>({ queryKey: ["payments", range.from, range.to], queryFn: () => getJson(`/api/payments?from=${range.from}&to=${range.to}`), staleTime: 60_000, refetchInterval: 120_000 });
  const { data: cover } = useCoverage();
  const { view, change, undo, canUndo } = useHistory<View>("tb_money", START, read);
  const [text, setText] = useSession("tb_money_words", ""), [look, setLook] = useKept<"chart" | "statement">("tb_money_look", "chart", oneOf(["chart", "statement"] as const));
  const dates = `${range.from}:${range.to}`, before = useRef(dates);
  useEffect(() => { if (before.current !== dates) { before.current = dates; change(() => ({ time: undefined })); } }, [dates, change]);

  const all = useMemo(() => data?.rows ?? [], [data]), needle = same(text);
  const from = range.preset === "all" && all.length ? localDay(new Date(all[all.length - 1].at)) : range.from, step = naturalStep(from, range.to);
  const ps = useMemo(() => slots(from, range.to, step), [from, range.to, step]), slotOf = (r: Row) => startOf(step, localDay(new Date(r.at)));
  const time = view.time && ps.some(p => p.key === view.time) ? view.time : undefined, whoName = view.who && all.find(r => same(whoOf(r)) === view.who);
  /** The entries that fit every choice, or every choice but some: what a choice is made in is not narrowed by it. */
  const fit = (but?: "time" | "whom") => all.filter(r => (but === "time" || !time || slotOf(r) === time)
    && (but === "whom" || ((!view.kind || kindOf(r) === view.kind) && (!whoName || same(whoOf(r)) === view.who) && (view.side === "all" || (r.amount > 0) === (view.side === "in"))))
    && (!needle || [r.info.who, r.info.address, r.coin, r.info.method, r.info.fiat, KINDS[kindOf(r)].name()].some(x => x != null && same(x).includes(needle))));
  const rows = fit(), total = sums(rows), who = groupBy(rows.filter(r => whoOf(r)), r => same(whoOf(r))).sort((a, b) => b.out + b.in - a.out - a.in);
  const unpriced = [...new Set(rows.filter(r => r.value === null).map(r => r.coin))], gaps = gapsOf(cover, "money", range.preset === "all" ? undefined : range.from);
  const span = range.preset === "all" ? say("All dates") : `${range.from} – ${range.to}`;

  const save = () => {
    const head = ["Date (UTC)", "Exchange", "Kind", "Direction", "Who", "Coin", "Amount", `Value (${currencyWord()})`, "Paid or received in money", "Money currency", "Rate", "Fee", "Network", "Address", "Method"];
    const lines = rows.map(r => [new Date(r.at).toISOString().slice(0, 19).replace("T", " "), exchangeName(r.exchange), KINDS[kindOf(r)].name(), r.amount > 0 ? "In" : "Out", r.info.who ?? "", r.coin, Math.abs(r.amount), r.value === null ? "" : Math.abs(r.value).toFixed(2), r.info.fiatAmount ?? "", r.info.fiat ?? "", r.info.rate ?? "", r.info.fee ?? "", r.info.network ?? "", r.info.address ?? "", r.info.method ?? ""]);
    const missing = gaps.length ? [[], ["What this report does not include"], ...gaps.map(g => [gapText(g)])] : [];
    const url = URL.createObjectURL(new Blob(["\ufeff" + [head, ...lines, ...missing].map(l => l.map(cell).join(",")).join("\r\n")], { type: "text/csv" }));
    const a = document.createElement("a");
    a.href = url; a.download = `money_in_and_out_${range.preset === "all" ? "all" : `${range.from}_${range.to}`}.csv`; a.click();
    URL.revokeObjectURL(url);
  };
  const print = () => {
    const w = window.open("", "_blank");
    if (!w) return;
    const m = (v: number) => esc(`${plain(Math.abs(v))} ${currencyWord()}`), table = (heads: string[], body: string[][]) => `<table><thead><tr>${heads.map((h, i) => `<th${i ? ' class="n"' : ""}>${esc(h)}</th>`).join("")}</tr></thead><tbody>${body.map(r => `<tr>${r.map((c, i) => `<td${i ? ' class="n"' : ""}>${c}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
    w.document.write(`<!DOCTYPE html><html><head><meta charset="utf-8"><title>${esc(say("Money in and out"))} ${esc(span)}</title><style>body{font-family:system-ui,"Segoe UI",sans-serif;background:white;color:#111;padding:32px;max-width:860px;margin:0 auto}h1{font-size:24px;margin:0 0 4px}h2{font-size:16px;margin:24px 0 0}.sub{color:#666;font-size:13px;margin:0}table{width:100%;border-collapse:collapse;margin-top:8px;font-size:12px}th{text-align:start;padding:6px 8px;border-bottom:2px solid #ccc;font-size:11px;color:#666}td{padding:5px 8px;border-bottom:1px solid #eee}.n{text-align:end}.gap{background:#fff7e6;border:1px solid #f0c36d;border-radius:8px;padding:10px 14px;font-size:12px;margin-top:16px}.gap ul{margin:6px 0 0;padding-inline-start:18px}</style></head><body>
      <h1>${esc(say("Money in and out"))}</h1><p class="sub">${esc(span)}${view.kind ? ` · ${esc(KINDS[view.kind].name())}` : ""}${text ? ` · “${esc(text)}”` : ""}</p>
      <p>${esc(say("Money in"))}: <b>${m(total.in)}</b> &nbsp; ${esc(say("Money out"))}: <b>${m(total.out)}</b> &nbsp; ${esc(say("Entries"))}: <b>${rows.length}</b></p>
      <div class="gap"><b>${esc(say("What this report does not include"))}</b>${gaps.length ? `<ul>${gaps.map(g => `<li>${esc(gapText(g))}</li>`).join("")}</ul>` : `<p>${esc(say("Nothing we know of is missing for these dates."))}</p>`}</div>
      <h2>${esc(say("By kind"))}</h2>${table([say("Kind"), say("Entries"), say("Money in"), say("Money out")], groupBy(rows, kindOf).map(k => [esc(KINDS[k.key].name()), String(k.n), m(k.in), m(k.out)]))}
      <h2>${esc(say("Who"))}</h2>${table([say("Name"), say("Entries"), say("Money in"), say("Money out")], who.slice(0, 40).map(p => [esc(p.name), String(p.n), m(p.in), m(p.out)]))}
      <h2>${esc(say("Every entry"))}</h2>${table([say("Date"), say("Kind"), say("Name"), say("Amount"), say("Value")], rows.map(r => [esc(stamp(r.at)), esc(KINDS[kindOf(r)].name()), esc(whoOf(r)), esc(`${r.amount > 0 ? say("In") : say("Out")} ${coins(r.amount)} ${r.coin}`), r.value === null ? "–" : m(r.value)]))}
      <p class="sub">${esc(say("Made with TraderBoard. Each value is at the price of its day."))} · ${esc(COMPANY)}</p></body></html>`);
    w.document.close();
    setTimeout(() => w.print(), 500);
  };

  const header = (
    <PageHead icon={ArrowLeftRight} title={t("nav.payments")} question={say("Where your money came from and where it went. Your trades are not part of it.")}>
      <div className="flex flex-wrap items-center gap-2">
        {rows.length > 0 && <>
          <Button variant="outline" size="sm" className="gap-1.5" onClick={save} title={say("Excel file (CSV)")} aria-label={say("Excel file (CSV)")}><Download className="h-3.5 w-3.5" />Excel</Button>
          <Button variant="outline" size="sm" className="gap-1.5" onClick={print} title={say("Print or save as PDF")} aria-label={say("Print or save as PDF")}><FileDown className="h-3.5 w-3.5" />PDF</Button>
        </>}
        <DateChooser value={range} onChange={setRange} />
      </div>
    </PageHead>
  );
  if (isLoading) return <div className="space-y-3">{header}<Skeleton className="h-16 rounded-xl" /><Skeleton className="h-96 rounded-xl" /></div>;
  if (isError || !data) return <div className="space-y-3">{header}<div className="space-y-2 rounded-xl border border-border bg-card p-4 text-sm"><p>{say("Your money in and out could not be loaded.")}</p><Button size="sm" variant="outline" onClick={() => void refetch()}>{say("Try again")}</Button></div></div>;
  if (!data.known) return (
    <div className="space-y-3">{header}
      <div className="rounded-xl border border-border bg-card p-8 text-center text-sm"><h2 className="font-semibold">{say("Nothing here yet")}</h2><p className="mx-auto mt-1 max-w-lg text-muted-foreground">{say("Connect Binance with a reading key to see Binance Pay, P2P, deposits and withdrawals. OKX and KuCoin give deposits and withdrawals.")}</p><Link href="/import" className="mt-2 inline-block text-primary hover:underline">{say("Connect an exchange")}</Link></div>
    </div>
  );

  if (!all.length) return <div className="space-y-3">{header}<div className="rounded-xl border border-border bg-card p-4 text-sm">{say("Nothing came in or went out in these dates.")}</div></div>;

  const slot = ps.find(p => p.key === time), people = groupBy(fit("whom").filter(r => whoOf(r)), r => same(whoOf(r)));
  const pickWho = (k: string) => change(v => ({ who: v.who === k ? undefined : k, kind: undefined, side: "all" }));
  const chips: [string, () => void][] = [
    ...(slot ? [[slotName(step, slot), () => change(() => ({ time: undefined }))] as [string, () => void]] : []), ...(view.kind ? [[KINDS[view.kind].name(), () => change(() => ({ kind: undefined }))] as [string, () => void]] : []),
    ...(whoName ? [[whoOf(whoName), () => change(() => ({ who: undefined }))] as [string, () => void]] : []), ...(view.side !== "all" ? [[SIDE[view.side](), () => change(() => ({ side: "all" }))] as [string, () => void]] : []),
    ...(needle ? [[`“${text.trim()}”`, () => setText("")] as [string, () => void]] : [])];
  const small = "inline-flex items-center gap-1 rounded-full border border-border bg-card px-2.5 py-0.5 text-xs font-medium transition-colors enabled:hover:border-primary/50 enabled:hover:text-primary disabled:opacity-40";
  return (
    <div className="space-y-3 pb-10">
      {header}
      <div className="grid items-start gap-3 xl:grid-cols-[minmax(0,1fr)_19rem]">
        <div className="min-w-0 space-y-3">
          <Hero total={total} rows={rows} who={who} />
          <div className="flex min-h-7 flex-wrap items-center gap-1.5 text-xs" aria-live="polite">
            {!chips.length && <span className="text-muted-foreground">{say("Click a kind, a name or a bar and the rest follows.")}</span>}
            {chips.map(([name, off]) => <button key={name} type="button" onClick={off} aria-label={say("Remove {name}", { name })} className="inline-flex max-w-64 items-center gap-1 rounded-full bg-primary px-2.5 py-1 font-medium text-primary-foreground hover:bg-primary/85"><bdi className="truncate">{name}</bdi><X className="h-3 w-3 shrink-0" /></button>)}
            <span className="ms-auto flex items-center gap-1.5">
              <button type="button" onClick={undo} disabled={!canUndo} className={small}><Undo2 className="h-3.5 w-3.5" />{say("Undo")}</button>
              <button type="button" onClick={() => { change(() => ({ time: undefined, kind: undefined, who: undefined, side: "all" })); setText(""); }} disabled={!chips.length} className={small}><RotateCcw className="h-3.5 w-3.5" />{say("Show all")}</button>
            </span>
          </div>
          <div className="grid items-start gap-3 md:grid-cols-2">
            {(["in", "out"] as const).map(way => <Flow key={way} way={way} rows={fit("whom")} view={view} who={whoName ? view.who : undefined} onKind={k => change(v => (v.kind === k && v.side === way ? { kind: undefined, side: "all" } : { kind: k, side: way, who: undefined }))} onWho={pickWho} />)}
          </div>
          <Panel title={look === "chart" ? say("Over time") : say("Money statement")} aside={<div className="flex flex-wrap items-center gap-4">
            {look === "chart" && <p className="flex gap-4 text-xs"><Mark paint={PAINT.in}>{SIDE.in()}</Mark><Mark paint={PAINT.out}>{SIDE.out()}</Mark></p>}
            <Switch<"chart" | "statement"> value={look} options={[["chart", say("Chart")], ["statement", say("Statement")]]} onChange={setLook} label={say("Over time")} />
          </div>}>
            {look === "chart" ? <Bars rows={fit("time")} ps={ps} slotOf={slotOf} name={p => slotName(step, p)} short={p => tick(step, p.key)} picked={time} onPick={k => change(v => ({ time: v.time === k ? undefined : k }))} />
              : <Statement rows={fit("time")} from={from} to={range.to} />}
          </Panel>
          <Panel title={<>{say("Every entry")} <span className="font-normal text-muted-foreground"><Ltr>{rows.length === all.length ? all.length.toLocaleString("en-US") : `${rows.length.toLocaleString("en-US")} / ${all.length.toLocaleString("en-US")}`}</Ltr></span></>}
            aside={<div className="flex flex-wrap items-center gap-2">
              <Switch<View["side"]> value={view.side} options={[["all", say("Both ways")], ["in", SIDE.in()], ["out", SIDE.out()]]} onChange={side => change(() => ({ side }))} label={say("Both ways")} />
              <label className="relative w-64"><Search aria-hidden className="absolute start-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" /><Input value={text} onChange={e => setText(e.target.value)} placeholder={say("Name, coin or address")} aria-label={say("Search these entries")} className="h-8 ps-8 text-sm" /></label>
            </div>}>
            {rows.length ? <Entries key={dates} rows={rows} /> : <p className="text-sm text-muted-foreground">{say("Nothing matches in these dates.")}</p>}
          </Panel>
        </div>
        <aside className="min-w-0 space-y-3 xl:sticky xl:top-14">
          {whoName && <Person rows={rows} name={whoOf(whoName)} of={sums(all)} />}
          <Whom people={people} picked={whoName ? view.who : undefined} onPick={pickWho} />
          {!whoName && rows.length > 1 && <StandsOut rows={rows} />}
          <Side title={say("How complete is this?")}>
            {gaps.length ? gaps.map(g => <Check key={g.id} title={gapPart(g)}>{noteText(g.note)}</Check>) : <Check good title={say("Nothing we know of is missing for these dates.")} />}
            <Check good title={say("Worth on its day")}>{say("Each amount is worth what its coin was worth that day.")}</Check>
            {unpriced.length > 0 && <Check title={say("No price found")}>{say("Not counted: {coins}", { coins: unpriced.slice(0, 8).join(", ") })}</Check>}
            {data.most && <Check title={say("Only the newest {n}", { n: data.most.toLocaleString("en-US") })}>{say("Choose shorter dates to see older ones.")}</Check>}
            <Link href="/health" className="block text-xs font-semibold text-primary hover:underline">{say("See everything that was read")}</Link>
          </Side>
        </aside>
      </div>
    </div>
  );
}

const Mark = ({ paint, children }: { paint: string; children: ReactNode }) => <span className="inline-flex items-center gap-1.5"><span aria-hidden className="h-2.5 w-2.5 rounded-sm" style={{ background: paint }} />{children}</span>;

// ── the one number, and three beside it ─────────────────────────────────────
function Hero({ total, rows, who }: { total: Sums; rows: Row[]; who: Group<string>[] }) {
  const more = total.in >= total.out, count = (way: Way) => entries(rows.filter(r => (r.amount > 0) === (way === "in")).length), side: Way = total.out > 0 ? "out" : "in", top = who.length > 1 ? who.reduce((a, b) => (b[side] > a[side] ? b : a)) : null, all = total.in + total.out;
  return (
    <section className="space-y-3 rounded-xl border border-border bg-card p-4">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
        <div className="min-w-32">
          <p className="text-xs text-muted-foreground">{more ? say("More came in than went out") : say("More went out than came in")}</p>
          <p className="text-3xl font-bold leading-tight"><Money v={total.in - total.out} /></p>
          <p className="text-xs text-muted-foreground">{say("Neither a profit nor a loss")}</p>
        </div>
        <div className="grid flex-1 gap-2 sm:grid-cols-[repeat(3,minmax(min-content,1fr))]">
          <Tile label={<Mark paint={PAINT.in}>{SIDE.in()}</Mark>} value={<Money v={total.in} />} note={count("in")} />
          <Tile label={<Mark paint={PAINT.out}>{SIDE.out()}</Mark>} value={<Money v={total.out} />} note={count("out")} />
          {top && top[side] > 0 ? <Tile label={side === "out" ? say("Received the most") : say("Sent you the most")} value={<bdi className="block max-w-44 truncate">{top.name}</bdi>} note={say("{p} of it, in {n}", { p: pct(top[side] / total[side]), n: entries(top.rows.filter(r => (r.amount > 0) === (side === "in")).length) })} />
            : <Tile label={say("Usual entry")} value={rows.some(r => r.value !== null) ? <Money v={median(rows.filter(r => r.value !== null).map(r => Math.abs(r.value!)))} /> : "–"} note={say("Half are larger, half are smaller.")} />}
        </div>
      </div>
      {all > 0 && <span aria-hidden className="flex h-2 gap-0.5 overflow-hidden rounded-full">{(["in", "out"] as const).map(w => <span key={w} style={{ width: `${(total[w] / all) * 100}%`, background: PAINT[w] }} />)}</span>}
    </section>
  );
}

// ── where it came from, and where it went ───────────────────────────────────
const TOP = 5;
function Flow({ way, rows, view, who, onKind, onWho }: { way: Way; rows: Row[]; view: View; who?: string; onKind: (k: Kind) => void; onWho: (k: string) => void }) {
  const mine = rows.filter(r => (r.amount > 0) === (way === "in")), kinds = groupBy(mine, kindOf).sort((a, b) => b[way] - a[way]), all = sums(mine)[way];
  const [shown, setShown] = useSession<Record<string, boolean>>(`tb_money_names_${way}`, {}), [more, setMore] = useState<Record<string, boolean>>({});
  return (
    <Panel title={way === "in" ? say("Came in from") : say("Went out to")} aside={<Money v={all} className="font-semibold" />}>
      {!kinds.length ? <p className="text-sm text-muted-foreground">{way === "in" ? say("Nothing came in.") : say("Nothing went out.")}</p> : <ul className="space-y-3">
        {kinds.map(k => {
          const names = groupBy(k.rows.filter(r => whoOf(r)), r => same(whoOf(r))).sort((a, b) => b[way] - a[way]), open = shown[k.key] ?? false, on = view.kind === k.key && view.side === way, dim = (view.kind || view.side !== "all") && !on && !(view.side === way && !view.kind);
          return (
            <li key={k.key} className={cn("transition-opacity", dim && "opacity-45")}>
              <div className="flex items-start gap-1">
                <button type="button" aria-pressed={on} onClick={() => onKind(k.key)} className={cn("min-w-0 flex-1 rounded px-1 py-0.5 text-start hover:bg-muted/50", on && "bg-primary/10")} {...hover(() => <TipBox title={KINDS[k.key].name()} sub={KINDS[k.key].about()} lines={[{ name: say("Entries"), value: k.n }, { name: say("Average"), value: <Money v={k[way] / k.n} /> }, { name: say("Latest"), value: day(k.last) }]} hint={on ? say("Click again to clear") : say("Click to see only these")} />)}>
                  <ShareBar name={<span className="font-medium">{KINDS[k.key].name()}</span>} note={all ? pct(k[way] / all) : undefined} v={k[way]} most={all} value={<Money v={k[way]} />} paint={PAINT[way]} />
                </button>
                {!names.length ? <span aria-hidden className="w-5 shrink-0" /> : <button type="button" aria-expanded={open} aria-label={say("Names in {kind}", { kind: KINDS[k.key].name() })} onClick={() => setShown(s => ({ ...s, [k.key]: !open }))} className="mt-0.5 rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground"><ChevronDown aria-hidden className={cn("h-4 w-4 transition-transform", open && "rotate-180")} /></button>}
              </div>
              {open && names.length > 0 && (
                <ul className="mt-1 border-s border-border ps-2 ms-2">
                  {names.slice(0, more[k.key] ? 40 : TOP).map(p => (
                    <li key={p.key}><button type="button" aria-pressed={who === p.key} onClick={() => onWho(p.key)} className={cn("flex w-full items-baseline justify-between gap-3 rounded px-1.5 py-1 text-start text-xs hover:bg-muted/60", who === p.key && "bg-primary/10 font-semibold")}>
                      <span className="min-w-0 truncate"><bdi>{p.name}</bdi> <span className="text-[11px] font-normal text-muted-foreground">{entries(p.n)}</span></span><Money v={p[way]} />
                    </button></li>
                  ))}
                  {names.length > TOP && <li><button type="button" onClick={() => setMore(m => ({ ...m, [k.key]: !m[k.key] }))} className="px-1.5 py-1 text-[11px] font-semibold text-primary hover:underline">{more[k.key] ? say("Show fewer") : say("Show all {n}", { n: names.length })}</button></li>}
                </ul>
              )}
            </li>
          );
        })}
      </ul>}
    </Panel>
  );
}

// ── over time ───────────────────────────────────────────────────────────────
interface Slot { key: string; from: string; to: string }
function Bars({ rows, ps, slotOf, name, short: label, picked, onPick }: { rows: Row[]; ps: Slot[]; slotOf: (r: Row) => string; name: (p: Slot) => string; short: (p: Slot) => string; picked?: string; onPick: (key: string) => void }) {
  const by = new Map(groupBy(rows, slotOf).map(g => [g.key, g])), bars = ps.map(p => { const g = by.get(p.key); return { ...p, label: label(p), in: g?.in ?? 0, out: g?.out ?? 0, n: g?.n ?? 0, rows: g?.rows ?? [] }; });
  const tip = (b: (typeof bars)[number]) => {
    const kinds = groupBy(b.rows, kindOf).sort((x, y) => y.in + y.out - x.in - x.out).slice(0, 5);
    return (
      <TipBox title={name(b)} sub={say("[n|# entry|# entries]", { n: b.n })} hint={b.n ? (picked === b.key ? say("Click again to clear") : say("Click to see only these")) : undefined} lines={b.n ? [{ name: say("Money in"), value: <Money v={b.in} />, mark: <Mark paint="var(--series-2)">{null}</Mark> }, { name: say("Money out"), value: <Money v={b.out} />, mark: <Mark paint="var(--series-1)">{null}</Mark> }] : []}>
        {kinds.length > 1 && <dl className="border-t border-border pt-1">{kinds.map(k => <div key={k.key} className="flex justify-between gap-5 py-px"><dt className="text-muted-foreground">{KINDS[k.key].name()}</dt><dd><Money v={k.in + k.out} /></dd></div>)}</dl>}
      </TipBox>
    );
  };
  const cells = bars.map(b => <Cell key={b.key} fillOpacity={picked && picked !== b.key ? 0.3 : 1} />);
  return (
    <div dir="ltr" className="h-56"><ResponsiveContainer width="100%" height="100%">
      <BarChart data={bars} barGap={2} margin={{ top: 6, right: 6, bottom: 0, left: 0 }} className="cursor-pointer" onClick={(e: { activeTooltipIndex?: number } | null) => { const b = bars[e?.activeTooltipIndex ?? -1]; if (b?.n) onPick(b.key); }}>
        <CartesianGrid vertical={false} stroke="hsl(var(--border))" />
        <XAxis dataKey="label" tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }} tickLine={false} axisLine={false} minTickGap={16} />
        <YAxis width={56} tick={<MoneyTick size={11} neutral />} tickLine={false} axisLine={false} />
        <Tooltip isAnimationActive={false} cursor={CURSOR} content={tipOf<(typeof bars)[number]>(tip)} />
        <Bar dataKey="in" fill={PAINT.in} radius={[4, 4, 0, 0]} maxBarSize={22} isAnimationActive={false}>{cells}</Bar>
        <Bar dataKey="out" fill={PAINT.out} radius={[4, 4, 0, 0]} maxBarSize={22} isAnimationActive={false}>{cells}</Bar>
      </BarChart></ResponsiveContainer></div>
  );
}

// ── the same as a statement: kinds down, periods across ─────────────────────
type Grain = "week" | "month" | "quarter" | "year";
function Statement({ rows, from, to }: { rows: Row[]; from: string; to: string }) {
  const days = (Date.parse(to) - Date.parse(from)) / 86_400_000 + 1, grain: Grain = days <= 50 ? "week" : days <= 215 ? "month" : days <= 740 ? "quarter" : "year";
  const cols = grain === "year" ? Array.from({ length: +to.slice(0, 4) - +from.slice(0, 4) + 1 }, (_, i) => String(+from.slice(0, 4) + i)) : slots(from, to, grain).map(p => p.key);
  const colOf = (r: Row) => { const d = localDay(new Date(r.at)); return grain === "year" ? d.slice(0, 4) : startOf(grain, d); }, by = new Map(groupBy(rows, colOf).map(g => [g.key, g]));
  const cell = (v: number, k: string, strong = false, ways = false) => <td key={k} className={cn("whitespace-nowrap px-2 py-1.5 text-end last:pe-4", strong && "font-semibold", k === "all" && "sticky end-0 border-s border-border bg-card font-semibold")}>{!Math.round(v * 100) ? <span className="text-muted-foreground">–</span> : ways ? <span className="inline-flex items-center gap-1">{way(v)}<Money v={v} /></span> : <Money v={v} />}</td>;
  /** More came in, or more went out: the arrow says which. */
  const way = (v: number) => (v > 0 ? <ArrowDownToLine role="img" aria-label={SIDE.in()} className="h-3 w-3" style={{ color: PAINT.in }} /> : <ArrowUpFromLine role="img" aria-label={SIDE.out()} className="h-3 w-3" style={{ color: PAINT.out }} />);
  const line = (name: ReactNode, of: (g: Row[]) => number, strong = false, ways = false) => <tr key={String(name)} className={cn("border-b border-border/60 last:border-0", strong && "bg-muted/30")}><th scope="row" className={cn("sticky start-0 whitespace-nowrap bg-card py-1.5 pe-3 ps-4 text-start", strong ? "font-semibold" : "ps-8 font-normal text-muted-foreground")}>{name}</th>{cols.map(c => cell(of(by.get(c)?.rows ?? []), c, strong, ways))}{cell(of(rows), "all", strong, ways)}</tr>;
  const part = (way: Way) => <Fragment key={way}>{line(<Mark paint={PAINT[way]}>{SIDE[way]()}</Mark>, g => sums(g)[way], true)}{groupBy(rows.filter(r => (r.amount > 0) === (way === "in")), kindOf).sort((a, b) => b[way] - a[way]).map(k => line(KINDS[k.key].name(), g => sums(g.filter(r => kindOf(r) === k.key))[way]))}</Fragment>;
  return (
    <div className="-mx-4 -mb-2 overflow-x-auto">
      <table className="w-full text-xs">
        <thead className="text-muted-foreground"><tr className="border-b border-border"><th className="sticky start-0 bg-card" />{cols.map(c => <th key={c} className="whitespace-nowrap px-2 py-2 text-end font-medium">{grain === "year" ? <Ltr>{c}</Ltr> : tick(grain, c)}</th>)}<th className="sticky end-0 whitespace-nowrap border-s border-border bg-card px-2 py-2 pe-4 text-end font-semibold text-foreground">{say("Total")}</th></tr></thead>
        <tbody>{part("in")}{part("out")}{line(say("Difference"), g => { const s = sums(g); return s.in - s.out; }, true, true)}</tbody>
      </table>
      <p className="flex flex-wrap gap-x-4 px-4 pt-2 text-[11px] text-muted-foreground"><span className="inline-flex items-center gap-1">{way(1)}{say("More came in than went out")}</span><span className="inline-flex items-center gap-1">{way(-1)}{say("More went out than came in")}</span></p>
    </div>
  );
}

// ── every entry, by month ───────────────────────────────────────────────────
function Entries({ rows }: { rows: Row[] }) {
  const [sort, setSort] = useSort<(typeof SORTS)[number]>("tb_sort_money", SORTS, { key: "at", down: true }), [shown, setShown] = useState(PAGE), [months, setMonths] = useState(MONTHS), [open, setOpen] = useSession<Record<string, boolean>>("tb_money_months", {});
  const of: Record<(typeof SORTS)[number], (r: Row) => SortValue> = { at: r => Date.parse(r.at), kind: r => KINDS[kindOf(r)].name(), who: whoOf, value: r => (r.value === null ? null : Math.abs(r.value)) };
  const head = (id: (typeof SORTS)[number], label: string) => <th aria-sort={ariaSort(sort, id)} className={cn(TH, id === "value" ? "text-end" : "text-start")}><SortButton id={id} label={label} sort={sort} onSort={setSort} names={id === "kind" || id === "who"} /></th>;
  /** Only what the row does not show. */
  const tip = (r: Row) => (
    <TipBox title={`${r.amount > 0 ? say("Money in") : say("Money out")} · ${KINDS[kindOf(r)].name()}`} lines={[{ name: say("Time"), value: stamp(r.at) },
      r.value !== null && !!r.amount && { name: say("One {coin} that day", { coin: r.coin }), value: <Money v={r.value / r.amount} /> },
      !!r.info.rate && { name: say("Rate you agreed on"), value: <Ltr>{`${coins(r.info.rate)} ${r.info.fiat ?? ""}`}</Ltr> }, !!r.info.fee && { name: say("Fee"), value: <Ltr>{`${coins(r.info.fee)} ${r.coin}`}</Ltr> },
      !!r.info.network && { name: say("Network"), value: <bdi>{r.info.network}</bdi> }]}>
      {r.info.address && <p className="max-w-72 break-all border-t border-border pt-1"><span className="text-muted-foreground">{say("Address")}</span> <bdi dir="ltr">{r.info.address}</bdi></p>}
    </TipBox>
  );
  const line = (r: Row) => {
    const more = details(r), Way = r.amount > 0 ? ArrowDownToLine : ArrowUpFromLine;
            return (
              <tr key={r.id} {...hover(() => tip(r))} className="border-b border-border/60 last:border-0 hover:bg-muted/40">
                <td className={cn(TD, "whitespace-nowrap")}>{day(r.at)}<span className="block text-[11px] leading-4 text-muted-foreground">{exchangeName(r.exchange)}</span></td>
                <td className={TD}><span className="inline-flex items-center gap-1.5 whitespace-nowrap font-medium"><Way aria-hidden className="h-3.5 w-3.5" style={{ color: r.amount > 0 ? "var(--series-2)" : "var(--series-1)" }} />{r.amount > 0 ? say("In") : say("Out")}</span><span className="block text-[11px] leading-4 text-muted-foreground">{KINDS[kindOf(r)].name()}</span></td>
                <td className={cn(TD, "max-w-80")}><bdi className="block truncate">{whoOf(r) || "–"}</bdi>{more && <span className="block truncate text-[11px] leading-4 text-muted-foreground">{more}</span>}</td>
                <td className={cn(TD, "whitespace-nowrap text-end")}>{r.value !== null && <Money v={r.value} className="block font-semibold" />}<span className={cn("inline-flex items-center gap-1", r.value !== null && "text-[11px] leading-4 text-muted-foreground")}><CoinLogo symbol={r.coin} size={13} className="" /><bdi dir="ltr" className="tabular-nums">{coins(r.amount)} {r.coin}</bdi></span></td>
              </tr>
            );
  };
  const list = sorted(rows, of[sort.key], sort.down), byMonth = sort.key === "at" ? groupBy(list, r => localDay(new Date(r.at)).slice(0, 7)) : [], few = rows.length <= PAGE;
  const left = sort.key === "at" ? byMonth.length - months : list.length - shown;
  return (
    <div className="-mx-4 -mb-2 overflow-x-auto">
      <table className="w-full text-sm">
        <thead className="text-xs text-muted-foreground"><tr className="border-b border-border">{head("at", say("Date"))}{head("kind", say("Kind"))}{head("who", say("With whom"))}{head("value", say("Amount"))}</tr></thead>
        {sort.key !== "at" ? <tbody>{list.slice(0, shown).map(line)}</tbody> : byMonth.slice(0, months).map((m, i) => {
          const now = open[m.key] ?? (few || i === 0);
          return (
            <tbody key={m.key}>
              <tr className="border-b border-border bg-muted/40"><th colSpan={4} className="p-0 font-normal">
                <button type="button" aria-expanded={now} onClick={() => setOpen(o => ({ ...o, [m.key]: !now }))} className="flex w-full items-center gap-2 px-4 py-2 text-start text-sm hover:bg-muted/70">
                  <ChevronDown aria-hidden className={cn("h-4 w-4 shrink-0 text-muted-foreground transition-transform", !now && "-rotate-90 rtl:rotate-90")} />
                  <span className="font-semibold">{when(`${m.key}-01T12:00:00`, { month: "long", year: "numeric" })}</span><span className="text-xs text-muted-foreground">{entries(m.n)}</span>
                  <span className="ms-auto flex gap-4 text-xs font-semibold">{(["in", "out"] as const).map(w => m[w] > 0 && <span key={w} className="inline-flex items-center gap-1">{w === "in" ? <ArrowDownToLine role="img" aria-label={SIDE.in()} className="h-3.5 w-3.5" style={{ color: PAINT.in }} /> : <ArrowUpFromLine role="img" aria-label={SIDE.out()} className="h-3.5 w-3.5" style={{ color: PAINT.out }} />}<Money v={m[w]} /></span>)}</span>
                </button>
              </th></tr>
              {now && m.rows.map(line)}
            </tbody>
          );
        })}
      </table>
      {left > 0 && <div className="py-3 text-center"><Button size="sm" variant="outline" onClick={() => (sort.key === "at" ? setMonths(months + 24) : setShown(shown + 200))}>{sort.key === "at" ? say("Show older months ({n})", { n: left }) : say("Show more ({n} left)", { n: left })}</Button></div>}
    </div>
  );
}

// ── beside it ───────────────────────────────────────────────────────────────
const Side = ({ title, children }: { title: ReactNode; children: ReactNode }) => <section className="space-y-2 rounded-xl border border-border bg-card p-3"><h2 className={heading}>{title}</h2>{children}</section>;
const Line = ({ name, children }: { name: ReactNode; children: ReactNode }) => <div className="flex items-baseline justify-between gap-3 text-xs"><dt className="min-w-0 text-muted-foreground">{name}</dt><dd className="shrink-0 font-semibold">{children}</dd></div>;
const Check = ({ good, title, children }: { good?: boolean; title: ReactNode; children?: ReactNode }) => (
  <div className="flex gap-2 text-xs">{good ? <CircleCheck aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" /> : <Info aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />}<span><b className="font-semibold">{title}</b>{children && <span className="block text-muted-foreground">{children}</span>}</span></div>
);

/** Everybody by name or address, the largest first; what came from them and what went to them. */
function Whom({ people, picked, onPick }: { people: Group<string>[]; picked?: string; onPick: (k: string) => void }) {
  const [by, setBy] = useKept<"out" | "in" | "n">("tb_money_whom", "out", oneOf(["out", "in", "n"] as const)), [many, setMany] = useState(false);
  const list = [...people].sort((a, b) => b[by] - a[by] || b.in + b.out - a.in - a.out), at = list.findIndex(p => p.key === picked);
  return (
    <Side title={say("With whom")}>
      {!people.length ? <p className="text-xs text-muted-foreground">{say("The exchange gave no names for these.")}</p> : <>
        {people.length > 1 && <Switch<"out" | "in" | "n"> value={by} options={[["out", say("Out")], ["in", say("In")], ["n", say("Entries")]]} onChange={setBy} label={say("With whom")} />}
        <ul className="-mx-1">
          {list.slice(0, Math.max(many ? 60 : 8, at + 1)).map(p => (
            <li key={p.key}><button type="button" aria-pressed={picked === p.key} onClick={() => onPick(p.key)} className={cn("flex w-full items-baseline justify-between gap-3 rounded px-1 py-1 text-start text-xs hover:bg-muted/60", picked === p.key && "bg-primary/10")}>
              <span className="min-w-0"><bdi className="block truncate font-medium">{p.name}</bdi><span className="text-[11px] text-muted-foreground">{say("Last {date}", { date: day(p.last) })}</span></span>
              <span className="shrink-0 text-end font-semibold">{by === "n" ? <Ltr>{p.n}</Ltr> : p[by] ? <Money v={p[by]} /> : "–"}</span>
            </button></li>
          ))}
        </ul>
        {list.length > 8 && <button type="button" onClick={() => setMany(!many)} className="text-xs font-semibold text-primary hover:underline">{many ? say("Show fewer") : say("Show all {n}", { n: list.length })}</button>}
      </>}
    </Side>
  );
}

/** The one that was clicked. */
function Person({ rows, name, of }: { rows: Row[]; name: string; of: Sums }) {
  const s = sums(rows), sent = rows.filter(r => r.amount < 0 && r.value !== null).map(r => -r.value!), got = rows.filter(r => r.amount > 0 && r.value !== null).map(r => r.value!);
  return (
    <Side title={<bdi className="normal-case">{name}</bdi>}>
      <dl className="space-y-1.5">
        {s.out > 0 && <><Line name={say("Went out")}><Money v={s.out} /></Line><Line name={say("Part of all that went out")}><Ltr>{pct(s.out / of.out)}</Ltr></Line><Line name={say("Usual payment")}><Money v={median(sent)} /></Line></>}
        {s.in > 0 && <><Line name={say("Came in")}><Money v={s.in} /></Line><Line name={say("Part of all that came in")}><Ltr>{pct(s.in / of.in)}</Ltr></Line>{!s.out && <Line name={say("Usual payment")}><Money v={median(got)} /></Line>}</>}
        <Line name={say("Entries")}><Ltr>{rows.length}</Ltr></Line>
        {rows.length > 0 && <><Line name={say("First")}>{day(rows[rows.length - 1].at)}</Line><Line name={say("Latest")}>{day(rows[0].at)}</Line></>}
      </dl>
    </Side>
  );
}

function StandsOut({ rows }: { rows: Row[] }) {
  const priced = rows.filter(r => r.value !== null), top = (way: Way) => priced.filter(r => (r.amount > 0) === (way === "in")).reduce<Row | null>((a, r) => (!a || Math.abs(r.value!) > Math.abs(a.value!) ? r : a), null);
  const busy = groupBy(rows, r => localDay(new Date(r.at)).slice(0, 7)).reduce((a, b) => (b.n > a.n ? b : a));
  const largest = (way: Way, label: string) => { const r = top(way); return r && <Line name={<>{label}<span className="block text-[11px]">{day(r.at)}{whoOf(r) && <> · <bdi>{whoOf(r)}</bdi></>}</span></>}><Money v={r.value!} /></Line>; };
  return (
    <Side title={say("What stands out")}>
      <dl className="space-y-1.5">
        {largest("in", say("Largest in"))}{largest("out", say("Largest out"))}
        {priced.length > 0 && <Line name={say("Usual entry")}><Money v={median(priced.map(r => Math.abs(r.value!)))} /></Line>}
        <Line name={<>{say("Busiest month")}<span className="block text-[11px]">{entries(busy.n)}</span></>}>{when(`${busy.key}-01T12:00:00`, { month: "short", year: "numeric" })}</Line>
      </dl>
    </Side>
  );
}
