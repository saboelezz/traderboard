import { say, withForms } from "@/lib/say";
import { Fill } from "@/components/Fill";
import { CoinLogo } from "@/components/CoinLogo";
import { Amount, MoneyTick } from "@/components/Amount";
import { CURSOR, hover, tipOf } from "@/components/FollowTip";
import { TipBox, TradeByIdTip, TradesTip, VersusTip, type Versus } from "@/components/Tips";
import { useMemo, useState, type ReactNode } from "react";
import { tinted, LEAST } from "@/lib/currency";
import { Link, useLocation } from "wouter";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import DateChooser from "@/components/DateChooser";
import { LatestTrades } from "@/components/LatestTrades";
import { around, datesQuery } from "@/lib/dates";
import { useDates } from "@/lib/use-dates";
import { FlaskConical } from "lucide-react";
import { PageHead } from "@/components/Panel";
import { useI18n } from "@/lib/i18n";
import { getJson } from "@/lib/get-json";
import { press } from "@/lib/press";
import { useRuleTemplate, useRuleText, type RuleKey } from "@/lib/rule-text";
import { useReviewText } from "@/lib/review-text";
import { cards, fold } from "@/lib/cards";
import { cn } from "@/lib/utils";

/**
 * The rule test: "What if I had followed my own rules?" The trader turns rules on, and the
 * page shows their real trades with every trade that breaks a rule skipped. Nothing is
 * invented: see api-python/traderboard/rule_test.py. Numbers come from GET /api/rule-test.
 */

type RuleId = "no_night" | "max_size" | "wait_after_loss" | "stop_after_losses" | "max_per_day";
interface Summary { finished: number; open: number; net: number; fees: number; wins: number; winRate: number | null; maxDrawdown: number }
interface Result {
  actual: Summary; kept: Summary; difference: number;
  rules: { id: RuleId; trades: number; net: number; wins: number; losses: number }[];
  skippedWinners: { trades: number; net: number };
  skippedLosers: { trades: number; net: number };
  skipped: { id: number; openedAt: string; symbol: string; market: string; net: number; rule: RuleId }[];
  months: { month: string; actual: number; kept: number }[];
  curve: { day: string; actual: number; kept: number }[];
  hasTrades: boolean;
}

/** Each rule: its choices (null for an on/off rule), its default, the query name, and the habit it works against. */
const RULES: { id: RuleId; choices: number[] | null; param: string; habit?: string }[] = [
  { id: "wait_after_loss", choices: [15, 30, 60, 120], param: "wait", habit: "quick_after_loss" },
  { id: "max_per_day", choices: [3, 5, 8, 10], param: "maxDay", habit: "busy_days" },
  { id: "no_night", choices: null, param: "night", habit: "late_night" },
  { id: "stop_after_losses", choices: [2, 3, 4], param: "stopAfter" },
  { id: "max_size", choices: [1.5, 2, 3], param: "maxSize", habit: "bigger_after_loss" },
];
type Setting = { on: boolean; value: number };
const DEFAULTS: Record<RuleId, Setting> = {
  wait_after_loss: { on: true, value: 30 },
  max_per_day: { on: true, value: 5 },
  no_night: { on: true, value: 1 },
  stop_after_losses: { on: false, value: 3 },
  max_size: { on: false, value: 2 },
};
const SHOWN = 15;

const money = (n: number, _sign = true) =>
  tinted(n);
const tone = (n: number | null | undefined) => (n == null || Math.abs(n) < LEAST ? "" : n > 0 ? "text-green-600 dark:text-green-400" : "text-red-600 dark:text-red-400");
const Ltr = ({ children, className }: { children: ReactNode; className?: string }) => <bdi dir="ltr" className={cn("tabular-nums", className)}>{children}</bdi>;
const Money = ({ v, className, sign = true }: { v: number; className?: string; sign?: boolean }) => <Ltr className={cn(tone(v), className)}>{money(v, sign)}</Ltr>;
const pct = (r: number | null) => (r == null ? "-" : `${Math.round(r * 100)}%`);

const Sentence = ({ k, parts }: { k: RuleKey; parts: Record<string, ReactNode> }) => <Fill text={useRuleTemplate()(k)} parts={parts} />;

export default function Backtest() {
  const [, go] = useLocation();
  const { t, lang } = useI18n();
  const tx = useRuleText(), words = useRuleTemplate();
  const rv = useReviewText();
  const [range, setRange] = useDates();
  const [settings, setSettings] = useState(DEFAULTS);
  const [showAll, setShowAll] = useState(false);
  const set = (id: RuleId, s: Partial<Setting>) => setSettings(prev => ({ ...prev, [id]: { ...prev[id], ...s } }));

  const anyOn = RULES.some(r => settings[r.id].on);
  const query = [datesQuery(range), ...RULES.filter(r => settings[r.id].on).map(r => `${r.param}=${settings[r.id].value}`)].join("&");
  const { data, isLoading, isError, isFetching, refetch } = useQuery<Result>({
    queryKey: ["rule-test", query],
    queryFn: () => getJson(`/api/rule-test?${query}`),
    placeholderData: keepPreviousData,
    staleTime: 30_000,
  });

  const fmt = useMemo(() => ({
    day: new Intl.DateTimeFormat(`${lang}-u-nu-latn`, { day: "numeric", month: "short", timeZone: "UTC" }),
    stamp: new Intl.DateTimeFormat(`${lang}-u-nu-latn`, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }),
    month: new Intl.DateTimeFormat(`${lang}-u-nu-latn`, { month: "long", year: "numeric", timeZone: "UTC" }),
  }), [lang]);
  const marketName = (m: string) => (m === "spot" || m === "futures" || m === "options" ? tx(m) : m === "margin" ? say("Margin") : m);

  const header = (
    <PageHead icon={FlaskConical} title={t("nav.backtest")} question={tx("question")}><DateChooser value={range} onChange={setRange} /></PageHead>
  );

  const ruleLines = (
    <div className="rounded-xl border border-border bg-card p-4 sm:p-5 space-y-1">
      <h2 className="font-semibold mb-2">{tx("rulesTitle")}</h2>
      {RULES.map(r => {
        const s = settings[r.id];
        const line = data?.rules.find(x => x.id === r.id);
        const raw = withForms(words(`rule_${r.id}` as RuleKey), () => s.value);
        return (
          <div key={r.id} className="flex items-start gap-3 py-2 border-t border-border/60 first-of-type:border-t-0" {...(s.on && line?.trades ? hover(() => (
            <TradesTip title={tx(`shortRule_${r.id}` as RuleKey)} from={range.from} to={range.to} where={{ ids: data!.skipped.filter(x => x.rule === r.id).map(x => x.id) }} lines={[
              { name: say("Skipped trades"), value: line.trades }, { name: say("That made money"), value: line.wins }, { name: say("That lost money"), value: line.losses }, { name: say("Your result would change by"), value: <Amount v={-line.net} />, strong: true }]} />
          )) : {})}>
            <Switch checked={s.on} onCheckedChange={on => set(r.id, { on })} aria-label={raw.replace("{x}", String(s.value))} className="mt-0.5" />
            <div className="min-w-0 flex-1">
              <div className={cn("text-sm", !s.on && "text-muted-foreground")}>
                {raw.split("{x}").map((piece, i) => (
                  <span key={i}>
                    {i > 0 && r.choices && (
                      <select value={s.value} disabled={!s.on} onChange={e => set(r.id, { value: Number(e.target.value) })} aria-label={raw.replace("{x}", String(s.value))}
                        className="mx-1 rounded-md border border-border bg-background px-1.5 py-0.5 text-sm tabular-nums disabled:opacity-60">
                        {r.choices.map(c => <option key={c} value={c}>{c}</option>)}
                      </select>
                    )}
                    {piece}
                  </span>
                ))}
              </div>
              <div className="text-xs text-muted-foreground mt-0.5 flex flex-wrap gap-x-3">
                {r.habit && <span>{tx("against", { habit: rv(r.habit as never) })}</span>}
                {s.on && line && (line.trades
                  ? <span><Sentence k="ruleEffect" parts={{ n: <Ltr>{line.trades}</Ltr>, v: <Money v={-line.net} /> }} /></span>
                  : <span>{tx("ruleNone")}</span>)}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );

  if (isLoading) {
    return <div className="space-y-6">{header}{ruleLines}<Skeleton className="h-72 rounded-xl" /></div>;
  }
  if (isError || !data) {
    return (
      <div className="space-y-6">
        {header}{ruleLines}
        <div className="rounded-xl border border-border p-6 text-sm space-y-3">
          <p>{tx("failed")}</p>
          <Button size="sm" variant="outline" onClick={() => refetch()}>{tx("retry")}</Button>
        </div>
      </div>
    );
  }
  if (!data.hasTrades) {
    return (
      <div className="space-y-6">
        {header}{ruleLines}
        <LatestTrades dates={range} onGo={d => setRange(around(range, d))}>
          <div className="rounded-xl border border-border p-6 text-sm space-y-3">
            <p>{tx("noTrades")}</p>
            <Link href="/import" className="text-primary hover:underline">{tx("importLink")}</Link>
          </div>
        </LatestTrades>
      </div>
    );
  }

  const { actual, kept, difference } = data;
  const skippedN = data.skippedWinners.trades + data.skippedLosers.trades;
  const shown = showAll ? data.skipped : data.skipped.slice(0, SHOWN);
  const both: [ReactNode, ReactNode] = [tx("colActual"), tx("colKept")];
  const stats: { key: RuleKey; a: ReactNode; k: ReactNode; help?: string; v: Versus }[] = [
    { key: "result", v: [tx("result"), "money", actual.net, kept.net], a: <Money v={actual.net} />, k: <Money v={kept.net} /> },
    { key: "trades", v: [tx("trades"), "count", actual.finished, kept.finished], a: <Ltr>{actual.finished}</Ltr>, k: <Ltr>{kept.finished}</Ltr> },
    { key: "winRate", v: [tx("winRate"), "pct", actual.winRate, kept.winRate], a: <Ltr>{pct(actual.winRate)}</Ltr>, k: <Ltr>{pct(kept.winRate)}</Ltr> },
    { key: "fees", v: [tx("fees"), "money", -actual.fees, -kept.fees], a: <Money v={-actual.fees} />, k: <Money v={-kept.fees} /> },
    { key: "drawdown", v: [tx("drawdown"), "money", actual.maxDrawdown, kept.maxDrawdown], a: <Money v={actual.maxDrawdown} />, k: <Money v={kept.maxDrawdown} />, help: tx("drawdownHelp") },
  ];

  return (
    <div className={cn("space-y-6", isFetching && "opacity-80 transition-opacity")}>
      {header}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        {ruleLines}

        <div className="space-y-4">
          <div {...(anyOn ? hover(() => <VersusTip title={t("nav.backtest")} names={both} change={say("Difference")} rows={stats.map(s => s.v)} />) : {})} className={cn("rounded-xl p-4 sm:p-5 text-sm leading-relaxed",
            !anyOn ? "bg-muted" : difference > 0.005 ? "bg-green-50 text-green-950 dark:bg-green-950/40 dark:text-green-100"
              : difference < -0.005 ? "bg-amber-50 text-amber-950 dark:bg-amber-950/40 dark:text-amber-100" : "bg-muted")}>
            <p className="text-base">
              {!anyOn ? tx("noRules")
                : Math.abs(difference) < LEAST ? tx("headSame")
                : <Sentence k={difference > 0 ? "headBetter" : "headWorse"} parts={{
                    kept: <Money v={kept.net} className="font-semibold" />,
                    actual: <Money v={actual.net} className="font-semibold" />,
                    diff: <Ltr className="font-semibold">{money(Math.abs(difference), false)}</Ltr>,
                  }} />}
            </p>
            {anyOn && skippedN > 0 && (
              <p className="mt-2">
                <Sentence k="skippedLine" parts={{
                  n: <Ltr>{skippedN}</Ltr>,
                  l: <Ltr>{data.skippedLosers.trades}</Ltr>, lv: <Money v={data.skippedLosers.net} />,
                  w: <Ltr>{data.skippedWinners.trades}</Ltr>, wv: <Money v={data.skippedWinners.net} />,
                }} />
              </p>
            )}
          </div>

          <div className="rounded-xl border border-border bg-card overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-muted-foreground">
                  <th className="text-start font-medium px-3 py-2" />
                  <th className="text-end align-bottom font-medium px-3 py-2 sm:whitespace-nowrap">{tx("colActual")}</th>
                  <th className="text-end align-bottom font-medium px-3 py-2 sm:whitespace-nowrap">{tx("colKept")}</th>
                </tr>
              </thead>
              <tbody>
                {stats.map(s => (
                  <tr key={s.key} className="border-t border-border/60" {...hover(() => <VersusTip title={tx(s.key)} names={both} change={say("Difference")} rows={[s.v]}>{s.help && <p className="text-muted-foreground">{s.help}</p>}</VersusTip>)}>
                    <td className="px-3 py-2">{tx(s.key)}</td>
                    <td className="px-3 py-2 text-end whitespace-nowrap">{s.a}</td>
                    <td className="px-3 py-2 text-end whitespace-nowrap font-semibold">{s.k}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {data.curve.length > 1 && (
        <div className="rounded-xl border border-border bg-card p-4">
          <h2 className="font-semibold mb-3">{tx("curveTitle")}</h2>
          <div dir="ltr" className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={data.curve} margin={{ top: 5, right: 10, left: 0, bottom: 0 }} className="cursor-pointer" onClick={(e: { activeTooltipIndex?: number } | null) => { const p = data.curve[e?.activeTooltipIndex ?? -1]; if (p) go(`/day/${p.day}`); }}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                <XAxis dataKey="day" tick={{ fontSize: 10 }} stroke="hsl(var(--muted-foreground))" minTickGap={30}
                  tickFormatter={d => fmt.day.format(new Date(d + "T00:00:00Z"))} />
                <YAxis tick={<MoneyTick />} stroke="hsl(var(--muted-foreground))" width={60} />
                <Tooltip isAnimationActive={false} cursor={CURSOR} content={tipOf<(typeof data.curve)[number]>(p => (
                  <TipBox title={fmt.day.format(new Date(p.day + "T00:00:00Z"))} hint={say("Click to open the day")} lines={[
                    { name: tx("colActual"), value: <Amount v={p.actual} />, mark: <span className="h-0.5 w-3" style={{ background: "hsl(var(--muted-foreground))" }} /> },
                    { name: tx("colKept"), value: <Amount v={p.kept} />, mark: <span className="h-0.5 w-3" style={{ background: "hsl(var(--chart-1))" }} /> },
                    { name: say("Difference"), value: <Amount v={p.kept - p.actual} />, strong: true }]} />
                ))} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Line type="monotone" dataKey="actual" name={tx("colActual")} stroke="hsl(var(--muted-foreground))" strokeWidth={2} dot={false} />
                <Line type="monotone" dataKey="kept" name={tx("colKept")} stroke="hsl(var(--chart-1))" strokeWidth={2} dot={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {data.months.length > 0 && (
        <div ref={fold} className="fold rounded-xl border border-border bg-card overflow-x-auto">
          <h2 className="font-semibold px-4 pt-4 pb-2 max-md:py-3.5">{tx("monthsTitle")}</h2>
          <table ref={cards} className="cards w-full text-sm">
            <thead>
              <tr className="text-muted-foreground">
                <th className="text-start font-medium px-4 py-2">{tx("month")}</th>
                <th className="text-end font-medium px-3 py-2 whitespace-nowrap">{tx("colActual")}</th>
                <th className="text-end font-medium px-3 py-2 whitespace-nowrap">{tx("colKept")}</th>
                <th className="text-end font-medium px-4 py-2 whitespace-nowrap">{tx("difference")}</th>
              </tr>
            </thead>
            <tbody>
              {data.months.map(m => { const first = `${m.month}-01`, last = new Date(Date.UTC(Number(m.month.slice(0, 4)), Number(m.month.slice(5)), 0)).toISOString().slice(0, 10), title = fmt.month.format(new Date(first + "T00:00:00Z"));
                // Only the part of the month that is in the chosen dates.
                const a = range.from > first ? range.from : first, b = range.to && range.to < last ? range.to : last, list = `/trades?from=${a}&to=${b}`; return (
                <tr key={m.month} className="border-t border-border/60" {...press(() => go(list))} {...hover(() => (
                  <TradesTip title={title} from={a} to={b} where={{ ids: data.skipped.map(x => x.id) }} caption={say("Skipped trades")} hint={say("Click to see these trades")} lines={[
                    { name: tx("colActual"), value: <Amount v={m.actual} /> }, { name: tx("colKept"), value: <Amount v={m.kept} /> }, { name: say("Difference"), value: <Amount v={m.kept - m.actual} />, strong: true }]} />
                ))}>
                  <td className="px-4 py-2 whitespace-nowrap"><Link href={list} className="text-primary hover:underline">{title}</Link></td>
                  <td className="px-3 py-2 text-end whitespace-nowrap"><Money v={m.actual} /></td>
                  <td className="px-3 py-2 text-end whitespace-nowrap"><Money v={m.kept} /></td>
                  <td className="px-4 py-2 text-end whitespace-nowrap font-semibold"><Money v={m.kept - m.actual} /></td>
                </tr>
              ); })}
            </tbody>
          </table>
        </div>
      )}

      {anyOn && data.skipped.length > 0 && (
        <div className="rounded-xl border border-border bg-card overflow-x-auto">
          <h2 className="font-semibold px-4 pt-4 pb-2">{tx("skippedTitle")}</h2>
          <table ref={cards} className="cards w-full text-sm">
            <thead>
              <tr className="text-muted-foreground">
                <th className="text-start font-medium px-4 py-2">{tx("date")}</th>
                <th className="text-start font-medium px-3 py-2">{tx("coin")}</th>
                <th className="text-start font-medium px-3 py-2">{tx("rule")}</th>
                <th className="text-end font-medium px-4 py-2">{tx("result")}</th>
              </tr>
            </thead>
            <tbody>
              {shown.map(s => (
                <tr key={s.id} className="border-t border-border/60" {...hover(() => <TradeByIdTip id={s.id} />)} {...press(() => go(`/trade/${s.id}`))}>
                  <td className="px-4 py-2 whitespace-nowrap"><bdi>{fmt.stamp.format(new Date(s.openedAt))}</bdi></td>
                  <td className="card-lead px-3 py-2 whitespace-nowrap"><Link href={`/trade/${s.id}`} className="text-primary hover:underline"><CoinLogo symbol={s.symbol} size={18} className="me-2" /><bdi dir="ltr">{s.symbol}</bdi></Link> <span className="text-xs text-muted-foreground">{marketName(s.market)}</span></td>
                  <td className="px-3 py-2 whitespace-nowrap text-muted-foreground">{tx(`shortRule_${s.rule}` as RuleKey)}</td>
                  <td className="card-net px-4 py-2 text-end whitespace-nowrap"><Money v={s.net} /></td>
                  <td className="card-sub md:hidden" style={{ whiteSpace: "normal" }}>{tx(`shortRule_${s.rule}` as RuleKey)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {data.skipped.length > SHOWN && (
            <div className="px-4 py-3 border-t border-border/60">
              <button type="button" onClick={() => setShowAll(v => !v)} className="text-sm text-primary hover:underline">
                {showAll ? tx("showLess") : tx("showAll", { n: data.skipped.length })}
              </button>
            </div>
          )}
        </div>
      )}

      <p className="text-xs text-muted-foreground max-w-3xl">{tx("honest")}</p>
    </div>
  );
}
